import { useAccount, useChainId, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'
import { useQueryClient } from '@tanstack/react-query'

import useWrite from '@/launch/hooks/write'
import useAddress from '@/launch/hooks/address'

import { readKey, readKeyPrefix } from '@/launch/hooks/contracts/queryKeys'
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
    const chainId = useChainId()
    const queryClient = useQueryClient()
    const { address: accountAddress } = useAccount()
    const { ScratchCardPrizePoolContractAddress, PrizePoolContractAddress } = useAddress()
    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite()

    const poolAddress = ScratchCardPrizePoolContractAddress || PrizePoolContractAddress

    // Cache-backed read (cache-contract-reads-react-query, design D1).
    const cachedRead = (functionName, args = []) =>
        queryClient.fetchQuery({
            queryKey: readKey({ chainId, address: poolAddress, functionName, args }),
            queryFn: () => readContract(config, { address: poolAddress, abi: ScratchCardPrizePoolABI, functionName, args }),
        })

    // Precise unit (design D2): claimPayout / setSellBenefitRate change this pool's reads.
    const invalidateContractReads = () =>
        queryClient.invalidateQueries({ queryKey: readKeyPrefix({ chainId, address: poolAddress }) })

    // ============ Reads ============

    const pendingPayoutOf = async (user) => cachedRead('pendingPayoutOf', [user ?? accountAddress])

    const getPrizePool = async (tokenId) => cachedRead('getPrizePool', [tokenId])

    /** Current sell benefit rate (permille, uint16). */
    const sellBenefitRate = async () => cachedRead('sellBenefitRate')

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
        if (tx) await invalidateContractReads()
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
        if (status === 'success') await invalidateContractReads()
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
