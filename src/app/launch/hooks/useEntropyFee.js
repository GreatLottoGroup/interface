'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useChainId, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'
import { useQueryClient } from '@tanstack/react-query'

import { readKey } from '@/launch/hooks/contracts/queryKeys'

/**
 * Product-agnostic Pyth Entropy fee reader. Reads the current fee (wei) ONCE on
 * mount (and on chain switch) for DISPLAY; it does NOT poll by default. Both
 * scratchcard and lottery expose a NO-ARG `entropyFee()` (inherited from
 * EntropyConsumerBase) / `getEntropyFee()`.
 *
 * On-demand model (design D6): the quote that feeds a draw/retry tx `value` is
 * read FRESH by the tx path itself — the draw/retry contract hooks fall back to
 * a live `getEntropyFee()` read whenever no `fee`/`feeBudget` is passed. So the
 * displayed quote never has to be kept live by a background interval (which used
 * to fire an eth_call every 10s per page). Callers that still want a
 * live-updating display can opt back into polling via `refreshMs > 0`; a manual
 * `refresh()` is always exposed (e.g. behind a refresh button).
 *
 * Inject the contract via `{ contractAddress, abi, feeFn }`. `feeFn` defaults to
 * `entropyFee` (the base getter); pass `getEntropyFee` for contracts that wrap it.
 *
 * Returns both `fee` (raw provider quote, for display) and `withBuffer`
 * (fee × 1.2 via integer math).
 *
 * @param {{ contractAddress?: string, abi?: any, feeFn?: string, refreshMs?: number, enabled?: boolean }} args
 */
export default function useEntropyFee({
    contractAddress, abi, feeFn = 'entropyFee',
    refreshMs = 0, enabled = true,
} = {}) {
    const config = useConfig()
    const chainId = useChainId()
    const queryClient = useQueryClient()

    const [fee, setFee] = useState(null)
    const [error, setError] = useState(null)
    const [loading, setLoading] = useState(false)
    const [updatedAt, setUpdatedAt] = useState(null)
    const aliveRef = useRef(true)

    const active = enabled && !!contractAddress && !!abi

    const refresh = useCallback(async () => {
        if (!active) return null
        setLoading(true)
        setError(null)
        try {
            // Route through the shared cache (cache-contract-reads-react-query) but as a FRESH
            // read (staleTime:0, design D6): the fee feeds the draw tx value and this hook owns
            // its own 10s polling cadence — it must never be served a stale 60s-cached quote.
            // Writing through fetchQuery still populates the cache so a co-located display read
            // of the same fee key dedupes against this poll.
            const f = await queryClient.fetchQuery({
                queryKey: readKey({ chainId, address: contractAddress, functionName: feeFn }),
                queryFn: () => readContract(config, { address: contractAddress, abi, functionName: feeFn }),
                staleTime: 0,
            })
            if (!aliveRef.current) return f
            setFee(typeof f === 'bigint' ? f : BigInt(f ?? 0))
            setUpdatedAt(Date.now())
            return f
        } catch (e) {
            if (!aliveRef.current) return null
            setError(e?.shortMessage || e?.message || 'Failed to load entropy fee')
            return null
        } finally {
            if (aliveRef.current) setLoading(false)
        }
    }, [active, config, contractAddress, abi, feeFn, queryClient, chainId])

    useEffect(() => {
        aliveRef.current = true
        if (!active) return undefined
        refresh()
        if (refreshMs > 0) {
            const id = setInterval(() => { refresh() }, refreshMs)
            return () => { aliveRef.current = false; clearInterval(id) }
        }
        return () => { aliveRef.current = false }
        // chainId in deps so a chain switch re-reads against the new network
    }, [active, refreshMs, refresh, chainId])

    const withBuffer = fee != null ? fee + fee / 5n : null // 1.2× integer math

    return { fee, withBuffer, error, loading, updatedAt, refresh }
}
