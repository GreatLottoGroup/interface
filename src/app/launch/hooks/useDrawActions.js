'use client'

import { useAccount, useChainId, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'
import { useQueryClient } from '@tanstack/react-query'

import useWrite from '@/launch/hooks/write'
import useDeadline from '@/launch/hooks/deadline'
import { readKey } from '@/launch/hooks/contracts/queryKeys'
import { generateUserRandomNumber } from '@/launch/lib/userRandom'
import {
    buildRevealCall,
    fetchRevelation,
    simulateReveal,
    toPythChainId,
} from '@/launch/lib/manualReveal'

/**
 * Product-agnostic write operations for the EntropyConsumerBase recovery surface:
 * `retryRequest`, manual `revealWithCallback`, and `claimPayout`. These three have
 * identical signatures across scratchcard and lottery (they live on the base /
 * shared PrizePool), so they are wrapped once here. Product-specific entrypoints
 * (draw / requestDraw / issueTicketAndDraw) keep their own arg shapes and stay in
 * the per-product contract hooks; they call into the watcher's `addPending`.
 *
 * Inject:
 *   - contractAddress / abi : the draw contract (exposes retryRequest, feeFn)
 *   - entropyAddress        : Pyth Entropy contract (for manual reveal)
 *   - entropyProvider       : CURRENT provider — fallback only; per-request reveal
 *                             uses the provider snapshotted on the pending entry
 *   - payoutAddress / payoutAbi / payoutFn : the contract holding claimPayout
 *                             (separate PrizePool); payoutFn defaults to 'claimPayout'
 *   - feeFn                 : entropy fee getter (default 'entropyFee')
 */
export default function useDrawActions({
    contractAddress, abi,
    entropyAddress, entropyProvider,
    payoutAddress, payoutAbi, payoutFn = 'claimPayout',
    feeFn = 'entropyFee',
} = {}) {
    const config = useConfig()
    const chainId = useChainId()
    const queryClient = useQueryClient()
    const { address: account } = useAccount()
    const { getDeadline } = useDeadline()
    const { write, error, isLoading, isSuccess, isPending, isConfirm, status } = useWrite()

    // Fee feeds the retry tx value → fresh read (staleTime:0, design D6); routed through the
    // shared cache so a co-located display read dedupes, but never served a stale 60s quote.
    const _readFee = async () => {
        const f = await queryClient.fetchQuery({
            queryKey: readKey({ chainId, address: contractAddress, functionName: feeFn }),
            queryFn: () => readContract(config, { address: contractAddress, abi, functionName: feeFn }),
            staleTime: 0,
        })
        return typeof f === 'bigint' ? f : BigInt(f ?? 0)
    }

    /**
     * retryRequest(oldSeq, newUserRandomNumber, deadline) — base signature.
     * Generates a fresh non-zero userRandom and pays a new entropy fee (old fee
     * never refunds, by contract policy). Returns [tx, status, meta].
     */
    const retry = async (oldSeq, opts = {}) => {
        const newUserRandomNumber = opts.userRandomNumber ?? generateUserRandomNumber()
        const deadline = opts.deadline ?? (await getDeadline())
        const fee = opts.fee ?? (await _readFee())
        const value = opts.feeBudget ?? (fee + fee / 5n) // 1.2× headroom
        const [tx, st] = await write({
            account,
            address: contractAddress,
            abi,
            functionName: 'retryRequest',
            args: [BigInt(oldSeq), newUserRandomNumber, deadline],
            value,
        })
        return [tx, st, { newUserRandomNumber, fee, value }]
    }

    /**
     * Manual reveal recovery — push a stuck (recoverable) draw through without a
     * new entropy fee. MUST be attempted before `retry`: once retryRequest runs,
     * the old sequence's request is deleted and a reveal on it is silently
     * swallowed. The consumer UI enforces the mutual exclusion + confirmation.
     *
     * @param {import('@/launch/lib/pendingDraws').PendingDrawEntry} entry
     */
    const reveal = async (entry, opts = {}) => {
        const pythChainId = toPythChainId(chainId)
        // Use the provider snapshotted at request time; fall back to current.
        const provider = entry.entropyProvider || entropyProvider
        const { providerRevelation } = await fetchRevelation({
            pythChainId, seq: entry.seq, provider, fetchImpl: opts.fetchImpl,
        })
        const { gas } = await simulateReveal({
            config, entropyAddress, provider,
            seq: entry.seq,
            userRandomNumber: entry.userRandomNumber,
            providerRevelation,
            account,
        })
        const call = buildRevealCall({
            entropyAddress, provider, seq: entry.seq,
            userRandomNumber: entry.userRandomNumber, providerRevelation, gas,
        })
        const [tx, st] = await write({ account, ...call })
        return [tx, st, { provider, gas, providerRevelation }]
    }

    /** claimPayout() on the (separate) PrizePool — soft-pay fallback withdrawal. */
    const claimPayout = async () => {
        const [tx, st] = await write({
            account,
            address: payoutAddress,
            abi: payoutAbi,
            functionName: payoutFn,
            args: [],
        })
        return [tx, st]
    }

    return { retry, reveal, claimPayout, error, isLoading, isSuccess, isPending, isConfirm, status }
}
