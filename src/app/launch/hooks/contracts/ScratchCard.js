import { useAccount, useChainId, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'
import { useQueryClient } from '@tanstack/react-query'

import useWrite from '@/launch/hooks/write'
import useStableApi from '@/launch/hooks/useStableApi'
import usePermit from '@/launch/hooks/permit'
import useAddress from '@/launch/hooks/address'
import useDeadline from '@/launch/hooks/deadline'

import ScratchCardABI from '@/abi/ScratchCard.json'
import ScratchCardNFTABI from '@/abi/ScratchCardNFT.json'

import { readKey, readKeyPrefix } from '@/launch/hooks/contracts/queryKeys'
import { generateUserRandomNumber } from '@/launch/lib/userRandom'

/**
 * Mirror of the on-chain IScratchCard.CardStatusFilter enum (card-status-paged-query).
 * Used as the `status` arg to getCardOverviewsByStatus / listCardOverviewsByStatus.
 *   All=不过滤 / Active=!paused&&!stopped / Paused=paused&&!stopped / Stopped=stopped
 */
export const CardStatusFilter = { All: 0, Active: 1, Paused: 2, Stopped: 3 }

/**
 * Reads + writes for ScratchCard.sol.
 *
 * Issue / Buy / Draw paths follow the contract two-phase model:
 *   - draw / buyAndDraw: user transaction emits ScratchCardDrawRequested(seq...)
 *   - Pyth Provider callback emits ScratchCardDrawn(...) some seconds later.
 *
 * Recovery (retryRequest) and payout fallback (claimPayout) are NOT here:
 *   - retryRequest is the inherited base call, wrapped by the shared useDrawActions.
 *   - claimPayout / pendingPayoutOf live on the separate PrizePool — see
 *     hooks/contracts/ScratchCardPrizePool.js. The contract dropped the old
 *     claimTimedOutDraw / claimFailedDraw refund path (replace-refund-with-retry).
 */
export default function useScratchCard() {
    const config = useConfig()
    const chainId = useChainId()
    const queryClient = useQueryClient()
    const { address: accountAddress } = useAccount()
    const {
        ScratchCardContractAddress,
        ScratchCardNFTContractAddress,
        ScratchCardPrizePoolContractAddress,
        getScratchCardApproveSpender,
    } = useAddress()
    const { getDeadline } = useDeadline()

    // Cache-backed read (cache-contract-reads-react-query, design D1): route every read
    // through React Query's fetchQuery so display reads dedupe + hit the shared 60s cache,
    // while keeping the imperative `await getter()` call shape pages already use.
    //   - fresh:true → staleTime 0 (strong-time-sensitive write-feed reads, design D6)
    //   - fresh:false (default) → inherits the 60s QueryClient default
    const cachedRead = (functionName, args = [], { fresh = false } = {}) =>
        queryClient.fetchQuery({
            queryKey: readKey({ chainId, address: ScratchCardContractAddress, functionName, args }),
            queryFn: () => readContract(config, {
                address: ScratchCardContractAddress,
                abi: ScratchCardABI,
                functionName,
                args,
            }),
            ...(fresh ? { staleTime: 0 } : {}),
        })

    // Invalidation unit for a ScratchCard card op (design D2). A buy/draw/stop/issue is ONE
    // logical action that spans THREE deployed contracts: the card's own views live on
    // ScratchCard (overview / remainingCards / pendingCount / awardRemaining), but the held/
    // minted Card balance + enumeration live on the SEPARATE ScratchCardNFT contract, and the
    // prize pool balance on the SEPARATE PrizePool. Invalidating only the ScratchCard prefix
    // left NFT balanceOf / card lists (my-cards, manage-cards, buy-card) and pool reads stale
    // for the 60s window (code-review round 2). Invalidate all three sibling prefixes.
    // NB: the scratchcard pool is its OWN key — never fall back to PrizePoolContractAddress
    // (that is the GreatLottoCore lottery pool, a different contract). Unset → skipped by
    // .filter(Boolean) below.
    const invalidateContractReads = () => {
        const addrs = [
            ScratchCardContractAddress,
            ScratchCardNFTContractAddress,
            ScratchCardPrizePoolContractAddress,
        ]
        return Promise.all(
            addrs
                .filter(Boolean)
                .map((address) => queryClient.invalidateQueries({ queryKey: readKeyPrefix({ chainId, address }) }))
        )
    }

    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite()
    const permit = usePermit()

    // Writes use the merged ABI so that custom errors raised by the NFT
    // contract during burnCardForDraw / mintCard / pauseCard internals decode
    // cleanly. Reads stay on the bare ScratchCardABI because read paths never
    // cross-call into the NFT.
    const _abi = [...ScratchCardABI, ...ScratchCardNFTABI]

    // Resolve a usable deadline. Pages pass `deadline: 0n` as a "backfill it" sentinel;
    // `??` doesn't treat 0n as missing, so a literal 0 used to reach the contract and
    // trigger DeadLineExpiredTransaction. Pick the first positive candidate, else fetch one.
    const resolveDeadline = async (...cands) => {
        for (const c of cands) {
            try { if (c != null && BigInt(c) > 0n) return BigInt(c) } catch { /* not a number */ }
        }
        return getDeadline()
    }

    // ============ Reads — single ============
    // All display reads go through cachedRead (shared 60s cache + dedupe).

    const getCardOverview = async (tokenId) => cachedRead('getCardOverview', [tokenId])

    /** Batch overview. Throws ErrorBatchTooLarge on-chain when length > 20. */
    const getCardOverviewBatch = async (tokenIds) => cachedRead('getCardOverviewBatch', [tokenIds])

    /**
     * Global by-status paged catalog query (card-status-paged-query).
     * Returns { result: CardOverview[], nextCursor: bigint } for one page.
     * `status` is a CardStatusFilter value (see export below); `limit` must be 1..20
     * (MAX_OVERVIEW_BATCH) or the contract reverts ErrorBatchTooLarge.
     *
     * ⚠️ Termination contract: a page may return fewer than `limit` items (even 0)
     * while more cards remain — the contract's MAX_STATUS_SCAN_WINDOW (256) bounds the
     * scan, not the matches. NEVER treat `result.length < limit` as "done"; only
     * `nextCursor` governs (exhausted when nextCursor >= totalCards()).
     */
    const getCardOverviewsByStatus = async (status, cursor, limit) => {
        const [result, nextCursor] = await cachedRead('getCardOverviewsByStatus', [status, cursor, limit])
        return { result, nextCursor }
    }

    /**
     * Convenience: page through ALL cards matching `status`, accumulating the full set.
     * Loops from cursor 0 with limit 20, appending each page and advancing to the
     * returned nextCursor, until the cursor stops advancing (nextCursor <= cursor,
     * which the contract returns only once cursor >= total). Sparse/empty pages are
     * NOT an end signal (design D1) — the loop keeps going while the cursor advances.
     * Analogous to listCreatorCardIds; acceptable for the issue counts expected on
     * testnet rollout (event-log indexing is the follow-up for very large catalogs).
     */
    const listCardOverviewsByStatus = async (status) => {
        const acc = []
        let cursor = 0n
        for (;;) {
            const { result, nextCursor } = await getCardOverviewsByStatus(status, cursor, 20n)
            if (result?.length) acc.push(...result)
            // Termination + infinite-loop guard: the contract advances nextCursor past cursor
            // while cursor < total and returns nextCursor == total once exhausted, so a
            // non-advancing cursor means "done". BigInt() (not a null-coalesce) so a malformed
            // return surfaces loudly to the caller's try/catch instead of a silent partial list.
            const next = BigInt(nextCursor)
            if (next <= cursor) break // reached/passed total → exhausted (empty page ≠ end)
            cursor = next
        }
        return acc
    }

    const getPrizePool = async (tokenId) => cachedRead('getPrizePool', [tokenId])

    const remainingCards = async (tokenId) => cachedRead('remainingCards', [tokenId])

    const pendingCount = async (tokenId) => cachedRead('pendingCount', [tokenId])

    const awardRemaining = async (tokenId) => cachedRead('awardRemaining', [tokenId])

    // pending draw + payout
    const pendingDraw = async (sequenceNumber) => cachedRead('pendingDraw', [sequenceNumber])

    // NOTE: pendingPayoutOf / pendingPayoutCoinOf / claimPayout moved to the
    // separate PrizePool (single-currency GLC, no isEth) — see
    // hooks/contracts/ScratchCardPrizePool.js.

    // entropy fee for the next draw — fluctuates with provider config and feeds the draw
    // tx `value`. Strong-time-sensitive write-feed read → fresh (staleTime 0, design D6):
    // a stale quote could under-fund the entropy request.
    const getEntropyFee = async () => cachedRead('getEntropyFee', [], { fresh: true })

    const callbackGasLimit = async () => cachedRead('callbackGasLimit')

    const entropyTimeout = async () => cachedRead('entropyTimeout')

    const entropyProvider = async () => cachedRead('entropyProvider')

    // ============ Entropy governance writes (DEFAULT_ADMIN_ROLE) ============

    const setEntropyProvider = async (addr) => {
        const [tx] = await write({
            account: accountAddress,
            address: ScratchCardContractAddress,
            abi: _abi,
            functionName: 'setEntropyProvider',
            args: [addr],
        })
        // entropyProvider/callbackGasLimit/entropyTimeout getters are now 60s-cached; invalidate
        // so the admin panel's post-write refresh shows the new value, not the stale cache
        // (code-review round 2 sweep).
        if (tx) await invalidateContractReads()
        return tx
    }

    const setCallbackGasLimit = async (newLimit) => {
        const [tx] = await write({
            account: accountAddress,
            address: ScratchCardContractAddress,
            abi: _abi,
            functionName: 'setCallbackGasLimit',
            args: [newLimit],
        })
        if (tx) await invalidateContractReads()
        return tx
    }

    const setEntropyTimeout = async (newTimeout) => {
        const [tx] = await write({
            account: accountAddress,
            address: ScratchCardContractAddress,
            abi: _abi,
            functionName: 'setEntropyTimeout',
            args: [newTimeout],
        })
        if (tx) await invalidateContractReads()
        return tx
    }

    // ============ Writes — Issue ============

    const issueScratchCard = async (issueParam) => {
        const param = { ...issueParam, deadline: await resolveDeadline(issueParam.deadline) }
        const [tx, status] = await write({
            account: accountAddress,
            address: ScratchCardContractAddress,
            abi: _abi,
            functionName: 'issueScratchCard',
            args: [param],
        })
        // Mints a new Card on the ScratchCardNFT contract → invalidate so the creator's card
        // lists (manage-cards) and the global buy-card list pick it up (code-review round 2).
        if (status === 'success') await invalidateContractReads()
        return [tx, status]
    }

    const issueScratchCardWithSign = async (issueParam, totalCost) => {
        const deadline = await resolveDeadline(issueParam.deadline)
        const sign = await permit.getSignMessage(
            issueParam.payToken,
            getScratchCardApproveSpender(issueParam.payToken),
            totalCost,
            deadline,
        )
        if (!sign) return false
        const [tx, status] = await write({
            account: accountAddress,
            address: ScratchCardContractAddress,
            abi: _abi,
            functionName: 'issueScratchCardWithSign',
            args: [{ ...issueParam, deadline }, sign.v, sign.r, sign.s],
        })
        if (status === 'success') await invalidateContractReads()
        return [tx, status]
    }

    // ============ Writes — Buy ============

    const buyScratchCard = async (buyParam) => {
        const param = { ...buyParam, deadline: await resolveDeadline(buyParam.deadline) }
        const [tx, status] = await write({
            account: accountAddress,
            address: ScratchCardContractAddress,
            abi: _abi,
            functionName: 'buyScratchCard',
            args: [param],
        })
        if (status === 'success') await invalidateContractReads()
        return [tx, status]
    }

    const buyScratchCardWithSign = async (buyParam, totalCost) => {
        const deadline = await resolveDeadline(buyParam.deadline)
        const sign = await permit.getSignMessage(
            buyParam.payToken,
            getScratchCardApproveSpender(buyParam.payToken),
            totalCost,
            deadline,
        )
        if (!sign) return false
        const [tx, status] = await write({
            account: accountAddress,
            address: ScratchCardContractAddress,
            abi: _abi,
            functionName: 'buyScratchCardWithSign',
            args: [{ ...buyParam, deadline }, sign.v, sign.r, sign.s],
        })
        if (status === 'success') await invalidateContractReads()
        return [tx, status]
    }

    // ============ Writes — Async Draw (request phase) ============

    const draw = async (tokenId, quantity, opts = {}) => {
        const userRandomNumber = opts.userRandomNumber ?? generateUserRandomNumber()
        const deadline = await resolveDeadline(opts.deadline)
        const fee = opts.fee ?? (await getEntropyFee())
        const value = opts.feeBudget ?? feeWithBuffer(fee)

        const [tx, status] = await write({
            account: accountAddress,
            address: ScratchCardContractAddress,
            abi: _abi,
            functionName: 'draw',
            args: [tokenId, quantity, userRandomNumber, deadline],
            value,
        })
        if (status === 'success') await invalidateContractReads()
        return [tx, status, { userRandomNumber, fee, value }]
    }

    const buyAndDraw = async (buyParam, opts = {}) => {
        const userRandomNumber = opts.userRandomNumber ?? generateUserRandomNumber()
        const deadline = await resolveDeadline(opts.deadline, buyParam.deadline)
        const fee = opts.fee ?? (await getEntropyFee())
        const value = opts.feeBudget ?? feeWithBuffer(fee)

        const [tx, status] = await write({
            account: accountAddress,
            address: ScratchCardContractAddress,
            abi: _abi,
            functionName: 'buyAndDraw',
            args: [{ ...buyParam, deadline }, userRandomNumber],
            value,
        })
        if (status === 'success') await invalidateContractReads()
        return [tx, status, { userRandomNumber, fee, value }]
    }

    const buyAndDrawWithSign = async (buyParam, totalCost, opts = {}) => {
        const userRandomNumber = opts.userRandomNumber ?? generateUserRandomNumber()
        const deadline = await resolveDeadline(opts.deadline, buyParam.deadline)
        const fee = opts.fee ?? (await getEntropyFee())
        const value = opts.feeBudget ?? feeWithBuffer(fee)

        const sign = await permit.getSignMessage(
            buyParam.payToken,
            getScratchCardApproveSpender(buyParam.payToken),
            totalCost,
            deadline,
        )
        if (!sign) return false
        const [tx, status] = await write({
            account: accountAddress,
            address: ScratchCardContractAddress,
            abi: _abi,
            functionName: 'buyAndDrawWithSign',
            args: [{ ...buyParam, deadline }, userRandomNumber, sign.v, sign.r, sign.s],
            value,
        })
        if (status === 'success') await invalidateContractReads()
        return [tx, status, { userRandomNumber, fee, value }]
    }

    // ============ Recovery & payout ============
    // retryRequest (base) → shared useDrawActions.retry
    // claimPayout (separate PrizePool) → useScratchCardPrizePool.claimPayout
    // The contract-removed claimTimedOutDraw / claimFailedDraw are intentionally gone.

    // ============ Writes — Stop (creator-only) ============

    /** Requires `card.isPaused == true && totalSupply == 0 && pendingCount == 0` (M2 §7.1.4 guard) */
    const stopCard = async (tokenId) => {
        const [tx, status] = await write({
            account: accountAddress,
            address: ScratchCardContractAddress,
            abi: _abi,
            functionName: 'stopCard',
            args: [tokenId, await getDeadline()],
        })
        if (status === 'success') await invalidateContractReads()
        return [tx, status]
    }

    return useStableApi({
        // reads
        getCardOverview,
        getCardOverviewBatch,
        getCardOverviewsByStatus,
        listCardOverviewsByStatus,
        getPrizePool,
        remainingCards,
        pendingCount,
        awardRemaining,
        pendingDraw,
        getEntropyFee,
        callbackGasLimit,
        entropyTimeout,
        entropyProvider,

        // cache control — exposed so pages driven by EXTERNAL Pyth callbacks (e.g. the
        // my-cards drawnKey effect) can force-fresh the 3-contract reads before re-reading.
        // Mirrors GreatLotto's exported invalidateContractReads.
        invalidateContractReads,

        // writes
        setEntropyProvider,
        setCallbackGasLimit,
        setEntropyTimeout,
        issueScratchCard,
        issueScratchCardWithSign,
        buyScratchCard,
        buyScratchCardWithSign,
        draw,
        buyAndDraw,
        buyAndDrawWithSign,
        stopCard,

        // state
        error: error || permit.error,
        isLoading: isLoading || permit.isLoading,
        isSuccess: isSuccess || permit.isSuccess,
        isPending,
        isConfirm,
    })
}

/**
 * Multiply Pyth Entropy fee by 1.3x to absorb provider-side fee fluctuation
 * between fee quote and tx submission, plus a small headroom against OOG on
 * the callback path. design.md D6 / CLAUDE.md target 30%-50%; we sit at 30%
 * which is the conservative end without over-charging users.
 */
function feeWithBuffer(fee) {
    if (typeof fee !== 'bigint') return fee
    // 1.3x via integer math: fee + 3*fee/10
    return fee + (fee * 3n) / 10n
}
