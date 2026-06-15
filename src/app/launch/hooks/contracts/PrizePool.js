import { useAccount, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'

import useWrite from '@/launch/hooks/write'
import usePermit from '@/launch/hooks/permit'
import useAddress from '@/launch/hooks/address'
import useDeadline from '@/launch/hooks/deadline'

import PrizePoolABI from '@/abi/PrizePool.json'

/**
 * Reads + writes for the instant-draw GreatLotto PrizePool (single-currency GLC,
 * no isEth). Block-pool concepts are gone; the pool is a normal + rolling double
 * ledger with per-ticket debt and a soft-pay fallback (claimPayout).
 */
export default function usePrizePool() {
    const config = useConfig()
    const { address: accountAddress } = useAccount()
    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite()
    const permit = usePermit()
    const { PrizePoolContractAddress, getApproveSpender } = useAddress()
    const { getDeadline } = useDeadline()

    // ============ Pool / debt reads ============

    const getNormalPoolBalance = async () =>
        readContract(config, { address: PrizePoolContractAddress, abi: PrizePoolABI, functionName: 'getNormalPoolBalance' })

    const getRollingPoolBalance = async () =>
        readContract(config, { address: PrizePoolContractAddress, abi: PrizePoolABI, functionName: 'getRollingPoolBalance' })

    const getTotalDebt = async () =>
        readContract(config, { address: PrizePoolContractAddress, abi: PrizePoolABI, functionName: 'getTotalDebt' })

    const getDebt = async (tokenId) =>
        readContract(config, { address: PrizePoolContractAddress, abi: PrizePoolABI, functionName: 'getDebt', args: [tokenId] })

    const pendingPayoutOf = async (user) =>
        readContract(config, { address: PrizePoolContractAddress, abi: PrizePoolABI, functionName: 'pendingPayoutOf', args: [user ?? accountAddress] })

    // ============ Payout fallback ============

    const claimPayout = async () => {
        const [tx, status] = await write({
            account: accountAddress,
            address: PrizePoolContractAddress,
            abi: PrizePoolABI,
            functionName: 'claimPayout',
            args: [],
        })
        return [tx, status]
    }

    // ============ Investment (ERC4626, stablecoin only) ============

    const investmentDeposit = async (token, amount) => {
        const [tx] = await write({
            account: accountAddress,
            address: PrizePoolContractAddress,
            abi: PrizePoolABI,
            functionName: 'investmentDeposit',
            args: [token, amount, await getDeadline()],
        })
        return tx
    }

    const investmentDepositWithSign = async (token, amount) => {
        const deadline = await getDeadline()
        const sign = await permit.getSignMessage(token, getApproveSpender(token), amount, deadline)
        if (!sign) return false
        const [tx] = await write({
            account: accountAddress,
            address: PrizePoolContractAddress,
            abi: PrizePoolABI,
            functionName: 'investmentDepositWithSign',
            args: [token, amount, deadline, sign.v, sign.r, sign.s],
        })
        return tx
    }

    const investmentRedeem = async (token, shares) => {
        const [tx] = await write({
            account: accountAddress,
            address: PrizePoolContractAddress,
            abi: PrizePoolABI,
            functionName: 'investmentRedeem',
            args: [shares, token, await getDeadline()],
        })
        return tx
    }

    return {
        getNormalPoolBalance,
        getRollingPoolBalance,
        getTotalDebt,
        getDebt,
        pendingPayoutOf,
        claimPayout,
        investmentDeposit,
        investmentDepositWithSign,
        investmentRedeem,

        error: error || permit.error,
        isLoading: isLoading || permit.isLoading,
        isSuccess: isSuccess || permit.isSuccess,
        isPending,
        isConfirm,
    }
}
