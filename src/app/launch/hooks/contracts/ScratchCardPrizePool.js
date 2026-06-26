import { useAccount, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'

import useWrite from '@/launch/hooks/write'
import useAddress from '@/launch/hooks/address'

import ScratchCardPrizePoolABI from '@/abi/ScratchCardPrizePool.json'

/**
 * Reads + writes for the SEPARATE ScratchCard PrizePool (separate-prizepool-contract).
 *
 * The prize pool was split out of `ScratchCard is PrizePool` into its own deployed
 * contract. Payout fallback (`claimPayout`) and balances (`pendingPayoutOf`,
 * `getPrizePool`) live HERE, single-currency GLC — NO `isEth` parameter.
 *
 * Address resolves from `ScratchCardPrizePoolContractAddress`, falling back to the
 * generic `PrizePoolContractAddress` for current local environments where the
 * scratchcard pool is the only deployed pool. (C4 gives the lottery pool its own
 * key, so scratchcard must not rely on the generic key long-term.)
 */
export default function useScratchCardPrizePool() {
    const config = useConfig()
    const { address: accountAddress } = useAccount()
    const { ScratchCardPrizePoolContractAddress, PrizePoolContractAddress } = useAddress()
    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite()

    const poolAddress = ScratchCardPrizePoolContractAddress || PrizePoolContractAddress

    // ============ Reads ============

    const pendingPayoutOf = async (user) =>
        readContract(config, {
            address: poolAddress,
            abi: ScratchCardPrizePoolABI,
            functionName: 'pendingPayoutOf',
            args: [user ?? accountAddress],
        })

    const getPrizePool = async (tokenId) =>
        readContract(config, {
            address: poolAddress,
            abi: ScratchCardPrizePoolABI,
            functionName: 'getPrizePool',
            args: [tokenId],
        })

    /** Current sell benefit rate (permille, uint16). */
    const sellBenefitRate = async () =>
        readContract(config, {
            address: poolAddress,
            abi: ScratchCardPrizePoolABI,
            functionName: 'sellBenefitRate',
        })

    // ============ Writes ============

    // ============ Admin (DEFAULT_ADMIN_ROLE) ============

    /** setSellBenefitRate(uint16 rate) — rate is permille (‰), ≤ 50. */
    const setSellBenefitRate = async (rate) => {
        const [tx] = await write({
            account: accountAddress,
            address: poolAddress,
            abi: ScratchCardPrizePoolABI,
            functionName: 'setSellBenefitRate',
            args: [rate],
        })
        return tx
    }

    /** Withdraw all soft-pay fallback payouts owed to the caller (no params, no isEth). */
    const claimPayout = async () => {
        const [tx, status] = await write({
            account: accountAddress,
            address: poolAddress,
            abi: ScratchCardPrizePoolABI,
            functionName: 'claimPayout',
            args: [],
        })
        return [tx, status]
    }

    return {
        poolAddress,
        pendingPayoutOf,
        getPrizePool,
        sellBenefitRate,
        setSellBenefitRate,
        claimPayout,
        error,
        isLoading,
        isSuccess,
        isPending,
        isConfirm,
    }
}
