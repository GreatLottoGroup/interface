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

    // ============ Admin (DEFAULT_ADMIN_ROLE) ============

    /** Current sell benefit rate (permille, uint16). */
    const sellBenefitRate = async () =>
        readContract(config, { address: PrizePoolContractAddress, abi: PrizePoolABI, functionName: 'sellBenefitRate' })

    /** setSellBenefitRate(uint16 rate) — rate is permille (‰), ≤ 50. */
    const setSellBenefitRate = async (rate) => {
        const [tx] = await write({
            account: accountAddress,
            address: PrizePoolContractAddress,
            abi: PrizePoolABI,
            functionName: 'setSellBenefitRate',
            args: [rate],
        })
        return tx
    }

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

    // ============ Investment (position-NFT model) ============

    // Plain path: caller approves PrizePool then deposits. Mints an
    // InvestmentPosition NFT; returns the deposit tx.
    const investmentDeposit = async (token, amount, deadline) => {
        const [tx] = await write({
            account: accountAddress,
            address: PrizePoolContractAddress,
            abi: PrizePoolABI,
            functionName: 'investmentDeposit',
            args: [token, amount, deadline ?? await getDeadline()],
        })
        return tx
    }

    // NOTE (future): EIP-2612 permit path. Not wired up this phase — the
    // required path is plain approve + investmentDeposit. Kept for parity with
    // the contract ABI; deposit() above is the supported entry point.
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

    // Claim the accrued benefit on a position (does not close it).
    const claimBenefit = async (positionId) => {
        const [tx] = await write({
            account: accountAddress,
            address: PrizePoolContractAddress,
            abi: PrizePoolABI,
            functionName: 'claimBenefit',
            args: [positionId],
        })
        return tx
    }

    // Close a position: pull the position's remaining pool, burn the NFT.
    const investmentRedeem = async (positionId, deadline) => {
        const [tx] = await write({
            account: accountAddress,
            address: PrizePoolContractAddress,
            abi: PrizePoolABI,
            functionName: 'investmentRedeem',
            args: [positionId, deadline ?? await getDeadline()],
        })
        return tx
    }

    // Total assets currently held by the contract pool.
    const getContractPool = async () =>
        readContract(config, { address: PrizePoolContractAddress, abi: PrizePoolABI, functionName: 'getContractPool' })

    // Total remaining payable across all live positions.
    const getTotalPoolRemaining = async () =>
        readContract(config, { address: PrizePoolContractAddress, abi: PrizePoolABI, functionName: 'getTotalPoolRemaining' })

    return {
        getNormalPoolBalance,
        getRollingPoolBalance,
        getTotalDebt,
        getDebt,
        pendingPayoutOf,
        sellBenefitRate,
        setSellBenefitRate,
        claimPayout,
        investmentDeposit,
        investmentDepositWithSign,
        claimBenefit,
        investmentRedeem,
        getContractPool,
        getTotalPoolRemaining,

        error: error || permit.error,
        isLoading: isLoading || permit.isLoading,
        isSuccess: isSuccess || permit.isSuccess,
        isPending,
        isConfirm,
    }
}
