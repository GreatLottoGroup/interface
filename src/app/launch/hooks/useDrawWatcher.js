'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAccount, useChainId, useConfig } from 'wagmi'
import { getPublicClient, readContract } from 'wagmi/actions'
import { parseAbiItem } from 'viem'
import { useQueryClient } from '@tanstack/react-query'

import { readKey } from '@/launch/hooks/contracts/queryKeys'
import IEntropyV2ABI from '@/abi/IEntropyV2.json'
import {
    addPending as addPendingLs,
    classifyRequest,
    coarseStatus,
    forgetPending as forgetPendingLs,
    readPending,
} from '@/launch/lib/pendingDraws'

const DEFAULT_POLL_MS = 5_000
const ENTROPY_TIMEOUT_FALLBACK_S = 3_600 // contract default 1h

// Pyth EntropyStatusConstants — kept in sync with EntropyStatusConstants.sol
export const CALLBACK_FAILED = 3

// Base event emitted by BOTH products (EntropyConsumerBase). sequenceNumber is
// indexed, so we confirm "drawn" by a direct seq filter — no paired matching.
export const evtRequestFulfilled = parseAbiItem(
    'event RequestFulfilled(uint64 indexed sequenceNumber, address indexed requester, uint256 indexed tokenId)'
)

/**
 * Watch the user's pending Pyth Entropy draw requests — product-agnostic.
 *
 * Status taxonomy (aligned to EntropyConsumerBase; NO refund states):
 *   - 'requested'   : on-chain request exists, not timed out, callback not failed
 *   - 'recoverable' : timed out OR Pyth callbackStatus == CALLBACK_FAILED
 *                     (fine sub-cause on result.fine: recoverable-timed-out | recoverable-callback-failed)
 *   - 'drawn'       : request gone on-chain AND RequestFulfilled(seq) found (fast path, may carry bonus)
 *   - 'settling'    : request gone on-chain (callback fired, ticket minted in the same tx) but the
 *                     RequestFulfilled log hasn't surfaced yet. This is a NORMAL terminal-ish state:
 *                     consumers treat `settling` like `drawn` for the finalize/auto-switch flow and
 *                     confirm via the on-chain ticket (count grew / drawState==Drawn), so the drawn
 *                     transition NEVER depends on getLogs (which can lag on some RPCs / local chains).
 *   - 'unknown'     : pre-classify / read-error fallback only (never emitted by Pass 3)
 *
 * Inject the product via opts: contract address+abi, the request-getter fn name
 * (default 'getRequest' from the base), entropy contract address/provider, the
 * storage prefix, and the timeout-getter fn name (default 'entropyTimeout').
 */
export default function useDrawWatcher({
    contractAddress, abi,
    requestFn = 'getRequest',
    timeoutFn = 'entropyTimeout',
    entropyAddress, entropyProvider,
    storagePrefix,
    // Optional product-specific "drawn" event carrying the payout amount. The base
    // RequestFulfilled event has no bonus; when a product passes its Drawn event +
    // the amount field name, we pair it to the fulfilled seq by transaction hash
    // (both are emitted in the same Pyth-callback tx) and expose result.bonus.
    bonusEvent, bonusField,
    pollMs = DEFAULT_POLL_MS, enabled = true,
} = {}) {
    const config = useConfig()
    const { address } = useAccount()
    const chainId = useChainId()
    const queryClient = useQueryClient()

    const [entries, setEntries] = useState([])
    const [statuses, setStatuses] = useState({})
    const [timeoutS, setTimeoutS] = useState(ENTROPY_TIMEOUT_FALLBACK_S)

    const aliveRef = useRef(true)
    const pollingRef = useRef(false)
    const entriesRef = useRef(entries)
    useEffect(() => { entriesRef.current = entries }, [entries])

    const active = enabled && !!contractAddress && !!abi && !!storagePrefix && !!chainId

    const reload = useCallback(() => {
        setEntries(readPending(storagePrefix, chainId, address))
    }, [storagePrefix, chainId, address])
    useEffect(() => { reload() }, [reload])

    // Cache contract entropyTimeout once per (chain × contract). Fallback 1h.
    useEffect(() => {
        let cancelled = false
        if (!active) return undefined
        ;(async () => {
            try {
                // entropyTimeout is effectively immutable per (chain × contract) — weak-time
                // read through the shared cache (cache-contract-reads-react-query, design D1).
                const t = await queryClient.fetchQuery({
                    queryKey: readKey({ chainId, address: contractAddress, functionName: timeoutFn }),
                    queryFn: () => readContract(config, { address: contractAddress, abi, functionName: timeoutFn }),
                })
                if (!cancelled && t != null) setTimeoutS(Number(t))
            } catch { /* keep fallback */ }
        })()
        return () => { cancelled = true }
    }, [active, config, contractAddress, abi, timeoutFn, chainId, queryClient])

    const addPending = useCallback((entry) => {
        if (!chainId || !address || !storagePrefix) return
        const next = addPendingLs(storagePrefix, chainId, address, entry)
        setEntries(next)
        setStatuses((s) => ({ ...s, [entry.seq]: { status: 'requested', fine: 'requested', tokenId: entry.tokenId } }))
    }, [storagePrefix, chainId, address])

    const forget = useCallback((seq) => {
        if (!chainId || !address || !storagePrefix) return
        const seqStr = typeof seq === 'string' ? seq : String(seq)
        const next = forgetPendingLs(storagePrefix, chainId, address, seqStr)
        setEntries(next)
        setStatuses((s) => { const { [seqStr]: _omit, ...rest } = s; return rest })
    }, [storagePrefix, chainId, address])

    const runClassify = useCallback(async () => {
        if (pollingRef.current) return
        const snapshot = entriesRef.current
        if (!active || snapshot.length === 0) return
        pollingRef.current = true
        try {
            const updates = await classifyEntries({
                entries: snapshot,
                timeoutS,
                // Polling read of live request state → fresh (staleTime:0): the watcher owns its
                // 5s cadence and must never read a stale 60s-cached request status (it would
                // freeze the requested→drawn/recoverable transition). Still cache-routed for
                // dedupe within a single tick (design D1/D6).
                readRequest: (seq) => queryClient.fetchQuery({
                    queryKey: readKey({ chainId, address: contractAddress, functionName: requestFn, args: [BigInt(seq)] }),
                    queryFn: () => readContract(config, { address: contractAddress, abi, functionName: requestFn, args: [BigInt(seq)] }),
                    staleTime: 0,
                }),
                readPythStatus: (entry) => readPythCallbackStatus({ config, entropyAddress, entropyProvider: entry.entropyProvider || entropyProvider, seq: entry.seq }),
                findFulfilledSeqs: (resolved) => findFulfilledSeqs({ config, chainId, contractAddress, resolved, bonusEvent, bonusField }),
            })
            if (aliveRef.current && updates) setStatuses((prev) => ({ ...prev, ...updates }))
        } finally {
            pollingRef.current = false
        }
    }, [active, config, contractAddress, abi, requestFn, entropyAddress, entropyProvider, chainId, timeoutS, bonusEvent, bonusField, queryClient])

    // Interval poll. Fire immediately on mount / chain change.
    useEffect(() => {
        aliveRef.current = true
        if (!active) return undefined
        runClassify()
        const id = setInterval(runClassify, pollMs)
        return () => { aliveRef.current = false; clearInterval(id) }
    }, [active, pollMs, runClassify])

    // One-shot pass shortly after entries change (e.g. after addPending).
    useEffect(() => {
        if (!active || entries.length === 0) return undefined
        const t = setTimeout(runClassify, 100)
        return () => clearTimeout(t)
    }, [entries, active, runClassify])

    const watched = useMemo(() => entries.map((e) => ({
        ...e,
        status: statuses[e.seq]?.status ?? 'unknown',
        result: statuses[e.seq] ?? null,
    })), [entries, statuses])

    return { entries, watched, statuses, timeoutS, reload, addPending, forget, entropyAddress, entropyProvider }
}

/** Read Pyth callbackStatus for a sequence; returns null if not configured/unreadable. */
export async function readPythCallbackStatus({ config, entropyAddress, entropyProvider, seq }) {
    if (!entropyAddress || !entropyProvider) return null
    try {
        const req = await readContract(config, {
            address: entropyAddress,
            abi: IEntropyV2ABI,
            functionName: 'getRequestV2',
            args: [entropyProvider, BigInt(seq)],
        })
        return Number(req?.callbackStatus)
    } catch {
        return null
    }
}

/**
 * Find which resolved seqs have a RequestFulfilled event (drawn confirmation).
 * Returns a Map<seqStr, { txHash, bonus? }>. When `bonusEvent`/`bonusField` are given,
 * the product Drawn event in the SAME tx as RequestFulfilled is paired in to expose the
 * payout amount (the base event has no bonus, and the product event has no indexed seq).
 */
export async function findFulfilledSeqs({ config, chainId, contractAddress, resolved, bonusEvent, bonusField }) {
    if (resolved.length === 0) return new Map()
    let fromBlock
    for (const e of resolved) {
        if (e.blockNumber == null) continue
        const bn = BigInt(e.blockNumber)
        if (fromBlock == null || bn < fromBlock) fromBlock = bn
    }
    try {
        // wagmi/actions has no getLogs; use the viem public client directly.
        const client = getPublicClient(config, { chainId })
        if (!client) return new Map()
        const logs = await client.getLogs({
            address: contractAddress,
            event: evtRequestFulfilled,
            args: { sequenceNumber: resolved.map((e) => BigInt(e.seq)) },
            fromBlock: fromBlock ?? 'earliest',
            toBlock: 'latest',
        })
        const seqToTx = new Map()
        for (const log of logs) {
            const s = log.args?.sequenceNumber?.toString?.()
            if (s) seqToTx.set(s, log.transactionHash)
        }

        // Optional: index the product Drawn event's amount by tx hash.
        let txToBonus = null
        if (bonusEvent && bonusField && seqToTx.size > 0) {
            try {
                const bonusLogs = await client.getLogs({
                    address: contractAddress, event: bonusEvent,
                    fromBlock: fromBlock ?? 'earliest', toBlock: 'latest',
                })
                txToBonus = new Map()
                for (const bl of bonusLogs) {
                    const v = bl.args?.[bonusField]
                    if (v == null || !bl.transactionHash) continue
                    // A tx may emit more than one Drawn (defensive) — sum them.
                    txToBonus.set(bl.transactionHash, (txToBonus.get(bl.transactionHash) ?? 0n) + BigInt(v))
                }
            } catch { txToBonus = null }
        }

        const out = new Map()
        for (const [s, txHash] of seqToTx) {
            const bonus = txToBonus ? txToBonus.get(txHash) : undefined
            out.set(s, bonus != null ? { txHash, bonus: bonus.toString() } : { txHash })
        }
        return out
    } catch {
        return new Map()
    }
}

/**
 * Pure classification of pending entries — injected readers make it testable
 * without React or wagmi.
 *
 * @param {{ entries, timeoutS, now?, readRequest, readPythStatus, findFulfilledSeqs }} args
 *   - readRequest(seq) → { exists, requestedAt }
 *   - readPythStatus(entry) → callbackStatus int | null
 *   - findFulfilledSeqs(resolvedEntries[]) → Set<seqString>
 * @returns {Promise<Record<string,{status,fine,tokenId,requestedAt?}>>}
 */
export async function classifyEntries({ entries, timeoutS, now, readRequest, readPythStatus, findFulfilledSeqs }) {
    const updates = {}

    // Pass 1: on-chain request existence + requestedAt
    const reqResults = await Promise.all(entries.map(async (e) => {
        try { return { e, onChain: await readRequest(e.seq), error: null } }
        catch (err) { return { e, onChain: null, error: err } }
    }))

    const existsTrue = []
    const resolved = []
    for (const r of reqResults) {
        if (r.error) continue // skip this tick; retry next
        if (r.onChain?.exists === true) existsTrue.push(r)
        else resolved.push(r)
    }

    // Pass 2: classify existing requests; query Pyth callbackStatus only when not timed out
    await Promise.all(existsTrue.map(async (r) => {
        const timedOutFine = classifyRequest(r.onChain, timeoutS, { nowSeconds: now })
        if (timedOutFine === 'recoverable-timed-out') {
            updates[r.e.seq] = { status: 'recoverable', fine: timedOutFine, tokenId: r.e.tokenId, requestedAt: r.e.requestedAt }
            return
        }
        let callbackFailed = false
        const cs = await readPythStatus(r.e)
        if (cs === CALLBACK_FAILED) callbackFailed = true
        const fine = classifyRequest(r.onChain, timeoutS, { nowSeconds: now, callbackFailed })
        updates[r.e.seq] = { status: coarseStatus(fine), fine, tokenId: r.e.tokenId, requestedAt: r.e.requestedAt }
    }))

    // Pass 3: resolved (exists===false) → the callback fired and the ticket was minted in the same
    // tx. RequestFulfilled(seq) is the FAST path to 'drawn' (+bonus); if the log hasn't surfaced yet
    // it's 'settling', NOT 'unknown' — a normal "finalizing" state the consumer resolves off the
    // on-chain ticket. This keeps the drawn transition + auto-switch off the getLogs critical path.
    if (resolved.length > 0) {
        const fulfilled = await findFulfilledSeqs(resolved.map((r) => r.e))
        for (const r of resolved) {
            const s = r.e.seq
            if (fulfilled.has(s)) {
                // `.get?.` tolerates a plain Set injected by tests (drawn-only, no bonus).
                const bonus = fulfilled.get?.(s)?.bonus
                updates[s] = bonus != null
                    ? { status: 'drawn', fine: 'drawn', tokenId: r.e.tokenId, bonus }
                    : { status: 'drawn', fine: 'drawn', tokenId: r.e.tokenId }
            } else {
                updates[s] = { status: 'settling', fine: 'settling', tokenId: r.e.tokenId }
            }
        }
    }

    return updates
}
