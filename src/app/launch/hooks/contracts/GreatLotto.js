import { useAccount, useChainId, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'
import { useQueryClient } from '@tanstack/react-query'

import useWrite from '@/launch/hooks/write'
import useStableApi from '@/launch/hooks/useStableApi'
import usePermit from '@/launch/hooks/permit'

import useAddress from '@/launch/hooks/address'
import useDeadline from '@/launch/hooks/deadline'
import { generateUserRandomNumber } from '@/launch/lib/userRandom'

import { readKey, readKeyPrefix } from '@/launch/hooks/contracts/queryKeys'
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
    const chainId = useChainId()
    const queryClient = useQueryClient()
    const { address: accountAddress } = useAccount()
    const {
        GreatLottoContractAddress,
        GreatNftContractAddress,
        PrizePoolContractAddress,
        getApproveSpender,
    } = useAddress()
    const { getDeadline } = useDeadline()

    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite()
    const permit = usePermit()

    const _abi = [...GreatLottoABI, ...GreatLottoCoinABI]

    // Cache-backed read (cache-contract-reads-react-query, design D1). `fresh:true` → staleTime 0
    // for getEntropyFee (design D6): the fee feeds the draw tx `value`; a stale quote could
    // under-fund the entropy request.
    const cachedRead = (functionName, args = [], { fresh = false } = {}) =>
        queryClient.fetchQuery({
            queryKey: readKey({ chainId, address: GreatLottoContractAddress, functionName, args }),
            queryFn: () => readContract(config, { address: GreatLottoContractAddress, abi: GreatLottoABI, functionName, args }),
            ...(fresh ? { staleTime: 0 } : {}),
        })

    // Invalidation unit for a GreatLotto action (design D2). issue/draw/claimDebt span THREE
    // deployed contracts: GreatLotto's own state, the ticket NFT + draw state on the SEPARATE
    // GreatLottoNFT contract (listTicketsByOwner / getDrawState), and per-ticket debt on the
    // SEPARATE PrizePool (getDebt, consumed by lottery/my-tickets). Invalidating only the
    // GreatLotto prefix left those stale for 60s (code-review round 2). Invalidate all three.
    const invalidateContractReads = () => {
        const addrs = [GreatLottoContractAddress, GreatNftContractAddress, PrizePoolContractAddress]
        return Promise.all(
            addrs
                .filter(Boolean)
                .map((address) => queryClient.invalidateQueries({ queryKey: readKeyPrefix({ chainId, address }) }))
        )
    }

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
    const quoteTicket = async (numbers, multiple) => cachedRead('quoteTicket', [{ numbers, multiple }])

    /** Current Pyth entropy fee (wei). Fresh read (D6) — feeds draw tx value. */
    const getEntropyFee = async () => cachedRead('getEntropyFee', [], { fresh: true })

    const getDebt = async (tokenId) => cachedRead('getDebt', [tokenId])

    // ============ Entropy governance reads ============

    const getEntropyProvider = async () => cachedRead('entropyProvider')

    const getCallbackGasLimit = async () => cachedRead('callbackGasLimit')

    const getEntropyTimeout = async () => cachedRead('entropyTimeout')

    // ============ Entropy governance writes (DEFAULT_ADMIN_ROLE) ============

    const setEntropyProvider = async (addr) => {
        const [tx] = await write({
            account: accountAddress,
            address: GreatLottoContractAddress,
            abi: GreatLottoABI,
            functionName: 'setEntropyProvider',
            args: [addr],
        })
        // entropy getters are now 60s-cached; invalidate so the admin panel's post-write
        // refresh shows the new value, not the stale cache (code-review round 2 sweep).
        if (tx) await invalidateContractReads()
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
        if (tx) await invalidateContractReads()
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
        if (tx) await invalidateContractReads()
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
        if (status === 'success') await invalidateContractReads()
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
        if (status === 'success') await invalidateContractReads()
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
        if (status === 'success') await invalidateContractReads()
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
        if (status === 'success') await invalidateContractReads()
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
        if (status === 'success') await invalidateContractReads()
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
        if (status === 'success') await invalidateContractReads()
        return [tx, status]
    }

    return useStableApi({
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
        // Exposed so event-driven refreshers (e.g. my-tickets' drawn→refresh, fired by an
        // external Pyth callback that never ran a UI tx) can force-fresh the 3-contract reads.
        invalidateContractReads,

        error: error || permit.error,
        isLoading: isLoading || permit.isLoading,
        isSuccess: isSuccess || permit.isSuccess,
        isPending,
        isConfirm,
    })
}

/** 1.3× entropy fee buffer (provider fluctuation + callback OOG headroom). */
function feeWithBuffer(fee) {
    if (typeof fee !== 'bigint') return fee
    return fee + (fee * 3n) / 10n
}
