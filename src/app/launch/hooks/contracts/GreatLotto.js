import { useAccount, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'

import useWrite from '@/launch/hooks/write'
import usePermit from '@/launch/hooks/permit'

import useAddress from '@/launch/hooks/address'
import useDeadline from '@/launch/hooks/deadline'
import { generateUserRandomNumber } from '@/launch/lib/userRandom'

import GreatLottoABI from '@/abi/GreatLotto.json'
import GreatLottoCoinABI from '@/abi/GreatLottoCoin.json'

/**
 * Reads + writes for the instant-draw GreatLotto.sol (Pyth Entropy V2 async draw).
 *
 * Two-phase draw aligned to EntropyConsumerBase:
 *   - request: requestDraw(tokenId, userRandom) / issueTicketAndDraw(param, userRandom)
 *     emit LottoDrawRequested(tokenId, sequenceNumber, requester)
 *   - callback: provider fulfils → LottoDrawFulfilled(...). Recovery (retryRequest /
 *     manual reveal) is handled by the shared useDrawActions, not here.
 *
 * IssueParam = { numbers, multiple, token, channelId, deadline } (no targetBlock/periods).
 */
export default function useGreatLotto() {
    const config = useConfig()
    const { address: accountAddress } = useAccount()
    const { GreatLottoContractAddress, getApproveSpender } = useAddress()
    const { getDeadline } = useDeadline()

    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite()
    const permit = usePermit()

    const _abi = [...GreatLottoABI, ...GreatLottoCoinABI]

    // Resolve a usable deadline. Callers (issue.js etc.) pass `deadline: 0n` as a
    // "backfill it" sentinel; nullish-coalescing (`??`) does NOT treat 0n as missing,
    // so a literal 0 used to slip through and trigger DeadLineExpiredTransaction. Pick
    // the first positive candidate, else fetch a fresh deadline.
    const resolveDeadline = async (...cands) => {
        for (const c of cands) {
            try { if (c != null && BigInt(c) > 0n) return BigInt(c) } catch { /* not a number */ }
        }
        return getDeadline()
    }

    // ============ Reads ============

    /** quoteTicket(NumberParam{numbers, multiple}) → (totalCount, totalPrice). pure. */
    const quoteTicket = async (numbers, multiple) =>
        readContract(config, {
            address: GreatLottoContractAddress,
            abi: GreatLottoABI,
            functionName: 'quoteTicket',
            args: [{ numbers, multiple }],
        })

    /** Current Pyth entropy fee (wei). No args (callbackGasLimit is global admin state). */
    const getEntropyFee = async () =>
        readContract(config, {
            address: GreatLottoContractAddress,
            abi: GreatLottoABI,
            functionName: 'getEntropyFee',
        })

    const getDebt = async (tokenId) =>
        readContract(config, {
            address: GreatLottoContractAddress,
            abi: GreatLottoABI,
            functionName: 'getDebt',
            args: [tokenId],
        })

    // ============ Entropy governance reads ============

    const getEntropyProvider = async () =>
        readContract(config, { address: GreatLottoContractAddress, abi: GreatLottoABI, functionName: 'entropyProvider' })

    const getCallbackGasLimit = async () =>
        readContract(config, { address: GreatLottoContractAddress, abi: GreatLottoABI, functionName: 'callbackGasLimit' })

    const getEntropyTimeout = async () =>
        readContract(config, { address: GreatLottoContractAddress, abi: GreatLottoABI, functionName: 'entropyTimeout' })

    // ============ Entropy governance writes (DEFAULT_ADMIN_ROLE) ============

    const setEntropyProvider = async (addr) => {
        const [tx] = await write({
            account: accountAddress,
            address: GreatLottoContractAddress,
            abi: GreatLottoABI,
            functionName: 'setEntropyProvider',
            args: [addr],
        })
        return tx
    }

    const setCallbackGasLimit = async (newLimit) => {
        const [tx] = await write({
            account: accountAddress,
            address: GreatLottoContractAddress,
            abi: GreatLottoABI,
            functionName: 'setCallbackGasLimit',
            args: [newLimit],
        })
        return tx
    }

    const setEntropyTimeout = async (newTimeout) => {
        const [tx] = await write({
            account: accountAddress,
            address: GreatLottoContractAddress,
            abi: GreatLottoABI,
            functionName: 'setEntropyTimeout',
            args: [newTimeout],
        })
        return tx
    }

    // ============ Writes — issue (buy only) ============

    const issueTicket = async (issueParam) => {
        const param = { ...issueParam, deadline: await resolveDeadline(issueParam.deadline) }
        const [tx, status] = await write({
            account: accountAddress,
            address: GreatLottoContractAddress,
            abi: _abi,
            functionName: 'issueTicket',
            args: [param],
        })
        return [tx, status]
    }

    const issueTicketWithSign = async (issueParam, totalCost) => {
        const deadline = await resolveDeadline(issueParam.deadline)
        const sign = await permit.getSignMessage(
            issueParam.token,
            getApproveSpender(issueParam.token),
            totalCost,
            deadline,
        )
        if (!sign) return false
        const [tx, status] = await write({
            account: accountAddress,
            address: GreatLottoContractAddress,
            abi: _abi,
            functionName: 'issueTicketWithSign',
            args: [{ ...issueParam, deadline }, sign.v, sign.r, sign.s],
        })
        return [tx, status]
    }

    // ============ Writes — issue + immediate draw ============

    const issueTicketAndDraw = async (issueParam, opts = {}) => {
        const userRandomNumber = opts.userRandomNumber ?? generateUserRandomNumber()
        const deadline = await resolveDeadline(opts.deadline, issueParam.deadline)
        const fee = opts.fee ?? (await getEntropyFee())
        const value = opts.feeBudget ?? feeWithBuffer(fee)
        const [tx, status] = await write({
            account: accountAddress,
            address: GreatLottoContractAddress,
            abi: _abi,
            functionName: 'issueTicketAndDraw',
            args: [{ ...issueParam, deadline }, userRandomNumber],
            value,
        })
        return [tx, status, { userRandomNumber, fee, value }]
    }

    const issueTicketAndDrawWithSign = async (issueParam, totalCost, opts = {}) => {
        const userRandomNumber = opts.userRandomNumber ?? generateUserRandomNumber()
        const deadline = await resolveDeadline(opts.deadline, issueParam.deadline)
        const fee = opts.fee ?? (await getEntropyFee())
        const value = opts.feeBudget ?? feeWithBuffer(fee)
        const sign = await permit.getSignMessage(
            issueParam.token,
            getApproveSpender(issueParam.token),
            totalCost,
            deadline,
        )
        if (!sign) return false
        const [tx, status] = await write({
            account: accountAddress,
            address: GreatLottoContractAddress,
            abi: _abi,
            functionName: 'issueTicketAndDrawWithSign',
            args: [{ ...issueParam, deadline }, sign.v, sign.r, sign.s, userRandomNumber],
            value,
        })
        return [tx, status, { userRandomNumber, fee, value }]
    }

    // ============ Writes — draw an already-held ticket ============

    const requestDraw = async (tokenId, opts = {}) => {
        const userRandomNumber = opts.userRandomNumber ?? generateUserRandomNumber()
        const fee = opts.fee ?? (await getEntropyFee())
        const value = opts.feeBudget ?? feeWithBuffer(fee)
        const [tx, status] = await write({
            account: accountAddress,
            address: GreatLottoContractAddress,
            abi: _abi,
            functionName: 'requestDraw',
            args: [tokenId, userRandomNumber],
            value,
        })
        return [tx, status, { userRandomNumber, fee, value }]
    }

    const claimDebt = async (tokenId) => {
        const [tx, status] = await write({
            account: accountAddress,
            address: GreatLottoContractAddress,
            abi: _abi,
            functionName: 'claimDebt',
            args: [tokenId],
        })
        return [tx, status]
    }

    return {
        quoteTicket,
        getEntropyFee,
        getDebt,
        getEntropyProvider,
        getCallbackGasLimit,
        getEntropyTimeout,
        setEntropyProvider,
        setCallbackGasLimit,
        setEntropyTimeout,
        issueTicket,
        issueTicketWithSign,
        issueTicketAndDraw,
        issueTicketAndDrawWithSign,
        requestDraw,
        claimDebt,

        error: error || permit.error,
        isLoading: isLoading || permit.isLoading,
        isSuccess: isSuccess || permit.isSuccess,
        isPending,
        isConfirm,
    }
}

/** 1.3× entropy fee buffer (provider fluctuation + callback OOG headroom). */
function feeWithBuffer(fee) {
    if (typeof fee !== 'bigint') return fee
    return fee + (fee * 3n) / 10n
}
