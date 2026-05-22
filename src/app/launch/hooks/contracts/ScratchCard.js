import { useAccount, useConfig } from 'wagmi'
import { readContract } from '@wagmi/core'

import useWrite from '@/launch/hooks/write'
import usePermit from '@/launch/hooks/permit'
import useAddress from '@/launch/hooks/address'
import useDeadline from '@/launch/hooks/deadline'

import ScratchCardABI from '@/abi/ScratchCard.json'
import ScratchCardNFTABI from '@/abi/ScratchCardNFT.json'

import { generateUserRandomNumber } from '@/launch/scratchcard/lib/userRandom'

/**
 * Reads + writes for ScratchCard.sol.
 *
 * Issue / Buy / Draw paths follow the contract two-phase model:
 *   - draw / buyAndDraw: user transaction emits ScratchCardDrawRequested(seq...)
 *   - Pyth Provider callback emits ScratchCardDrawn(...) some seconds later.
 *
 * Refund paths (claimTimedOutDraw / claimFailedDraw) DO NOT refund Entropy fee.
 */
export default function useScratchCard() {
    const config = useConfig()
    const { address: accountAddress } = useAccount()
    const { ScratchCardContractAddress, getApproveSpender } = useAddress()
    const { getDeadline } = useDeadline()

    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite()
    const permit = usePermit()

    // Writes use the merged ABI so that custom errors raised by the NFT
    // contract during burnCardForDraw / mintCard / pauseCard internals decode
    // cleanly. Reads stay on the bare ScratchCardABI because read paths never
    // cross-call into the NFT.
    const _abi = [...ScratchCardABI, ...ScratchCardNFTABI]

    // ============ Reads — single ============

    const getCardOverview = async (tokenId) =>
        readContract(config, {
            address: ScratchCardContractAddress,
            abi: ScratchCardABI,
            functionName: 'getCardOverview',
            args: [tokenId],
        })

    /** Batch overview. Throws ErrorBatchTooLarge on-chain when length > 32. */
    const getCardOverviewBatch = async (tokenIds) =>
        readContract(config, {
            address: ScratchCardContractAddress,
            abi: ScratchCardABI,
            functionName: 'getCardOverviewBatch',
            args: [tokenIds],
        })

    const getPrizePool = async (tokenId) =>
        readContract(config, {
            address: ScratchCardContractAddress,
            abi: ScratchCardABI,
            functionName: 'getPrizePool',
            args: [tokenId],
        })

    const remainingCards = async (tokenId) =>
        readContract(config, {
            address: ScratchCardContractAddress,
            abi: ScratchCardABI,
            functionName: 'remainingCards',
            args: [tokenId],
        })

    const pendingCount = async (tokenId) =>
        readContract(config, {
            address: ScratchCardContractAddress,
            abi: ScratchCardABI,
            functionName: 'pendingCount',
            args: [tokenId],
        })

    const awardRemaining = async (tokenId) =>
        readContract(config, {
            address: ScratchCardContractAddress,
            abi: ScratchCardABI,
            functionName: 'awardRemaining',
            args: [tokenId],
        })

    // pending draw + payout
    const pendingDraw = async (sequenceNumber) =>
        readContract(config, {
            address: ScratchCardContractAddress,
            abi: ScratchCardABI,
            functionName: 'pendingDraw',
            args: [sequenceNumber],
        })

    const pendingPayoutOf = async (user, isEth) =>
        readContract(config, {
            address: ScratchCardContractAddress,
            abi: ScratchCardABI,
            functionName: 'pendingPayoutOf',
            args: [user ?? accountAddress, isEth],
        })

    const pendingPayoutCoinOf = async (user, isEth) =>
        readContract(config, {
            address: ScratchCardContractAddress,
            abi: ScratchCardABI,
            functionName: 'pendingPayoutCoinOf',
            args: [user ?? accountAddress, isEth],
        })

    // entropy fee for the next draw — fluctuates with provider config
    const getEntropyFee = async () =>
        readContract(config, {
            address: ScratchCardContractAddress,
            abi: ScratchCardABI,
            functionName: 'getEntropyFee',
        })

    const callbackGasLimit = async () =>
        readContract(config, {
            address: ScratchCardContractAddress,
            abi: ScratchCardABI,
            functionName: 'callbackGasLimit',
        })

    const entropyTimeout = async () =>
        readContract(config, {
            address: ScratchCardContractAddress,
            abi: ScratchCardABI,
            functionName: 'entropyTimeout',
        })

    // ============ Writes — Issue ============

    const issueScratchCard = async (issueParam) => {
        const param = { ...issueParam, deadline: issueParam.deadline ?? (await getDeadline()) }
        const [tx, status] = await write({
            account: accountAddress,
            address: ScratchCardContractAddress,
            abi: _abi,
            functionName: 'issueScratchCard',
            args: [param],
        })
        return [tx, status]
    }

    const issueScratchCardWithSign = async (issueParam, totalCost) => {
        const deadline = issueParam.deadline ?? (await getDeadline())
        const sign = await permit.getSignMessage(
            issueParam.payToken,
            getApproveSpender(issueParam.payToken),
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
        return [tx, status]
    }

    // ============ Writes — Buy ============

    const buyScratchCard = async (buyParam) => {
        const param = { ...buyParam, deadline: buyParam.deadline ?? (await getDeadline()) }
        const [tx, status] = await write({
            account: accountAddress,
            address: ScratchCardContractAddress,
            abi: _abi,
            functionName: 'buyScratchCard',
            args: [param],
        })
        return [tx, status]
    }

    const buyScratchCardWithSign = async (buyParam, totalCost) => {
        const deadline = buyParam.deadline ?? (await getDeadline())
        const sign = await permit.getSignMessage(
            buyParam.payToken,
            getApproveSpender(buyParam.payToken),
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
        return [tx, status]
    }

    // ============ Writes — Async Draw (request phase) ============

    const draw = async (tokenId, quantity, opts = {}) => {
        const userRandomNumber = opts.userRandomNumber ?? generateUserRandomNumber()
        const deadline = opts.deadline ?? (await getDeadline())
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
        return [tx, status, { userRandomNumber, fee, value }]
    }

    const buyAndDraw = async (buyParam, opts = {}) => {
        const userRandomNumber = opts.userRandomNumber ?? generateUserRandomNumber()
        const deadline = opts.deadline ?? buyParam.deadline ?? (await getDeadline())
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
        return [tx, status, { userRandomNumber, fee, value }]
    }

    const buyAndDrawWithSign = async (buyParam, totalCost, opts = {}) => {
        const userRandomNumber = opts.userRandomNumber ?? generateUserRandomNumber()
        const deadline = opts.deadline ?? buyParam.deadline ?? (await getDeadline())
        const fee = opts.fee ?? (await getEntropyFee())
        const value = opts.feeBudget ?? feeWithBuffer(fee)

        const sign = await permit.getSignMessage(
            buyParam.payToken,
            getApproveSpender(buyParam.payToken),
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
        return [tx, status, { userRandomNumber, fee, value }]
    }

    // ============ Writes — refund / payout ============

    const claimTimedOutDraw = async (sequenceNumber) => {
        const [tx, status] = await write({
            account: accountAddress,
            address: ScratchCardContractAddress,
            abi: ScratchCardABI,
            functionName: 'claimTimedOutDraw',
            args: [sequenceNumber],
        })
        return [tx, status]
    }

    const claimFailedDraw = async (sequenceNumber) => {
        const [tx, status] = await write({
            account: accountAddress,
            address: ScratchCardContractAddress,
            abi: ScratchCardABI,
            functionName: 'claimFailedDraw',
            args: [sequenceNumber],
        })
        return [tx, status]
    }

    const claimPayout = async (isEth) => {
        const [tx, status] = await write({
            account: accountAddress,
            address: ScratchCardContractAddress,
            abi: ScratchCardABI,
            functionName: 'claimPayout',
            args: [isEth],
        })
        return [tx, status]
    }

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
        return [tx, status]
    }

    return {
        // reads
        getCardOverview,
        getCardOverviewBatch,
        getPrizePool,
        remainingCards,
        pendingCount,
        awardRemaining,
        pendingDraw,
        pendingPayoutOf,
        pendingPayoutCoinOf,
        getEntropyFee,
        callbackGasLimit,
        entropyTimeout,

        // writes
        issueScratchCard,
        issueScratchCardWithSign,
        buyScratchCard,
        buyScratchCardWithSign,
        draw,
        buyAndDraw,
        buyAndDrawWithSign,
        claimTimedOutDraw,
        claimFailedDraw,
        claimPayout,
        stopCard,

        // state
        error: error || permit.error,
        isLoading: isLoading || permit.isLoading,
        isSuccess: isSuccess || permit.isSuccess,
        isPending,
        isConfirm,
    }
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
