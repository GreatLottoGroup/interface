import { useAccount, useChainId, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'
import { useQueryClient } from '@tanstack/react-query'

import useWrite from '@/launch/hooks/write'
import useStableApi from '@/launch/hooks/useStableApi'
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
 * Address resolves from `ScratchCardPrizePoolContractAddress` ONLY. There is no
 * fallback to the generic `PrizePoolContractAddress` — that key points at the
 * GreatLottoCore lottery pool, a different contract with different accounting.
 * Falling back would silently route claimPayout / pendingPayoutOf / getPrizePool
 * to the wrong pool (claimPayout/pendingPayoutOf share a signature, so it would
 * NOT revert — a silent money bug). If the scratchcard pool address is unset for
 * the active chain, reads/writes fail closed (visible) instead. The deploy sync
 * (infrastructure skills/deploy-local-and-sync) populates this key per chain.
 */
export default function useScratchCardPrizePool() {
    const config = useConfig()
    const chainId = useChainId()
    const queryClient = useQueryClient()
    const { address: accountAddress } = useAccount()
    const { ScratchCardPrizePoolContractAddress } = useAddress()
    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite()

    const poolAddress = ScratchCardPrizePoolContractAddress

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

    // ---- creator earnings ledger (pull payment; all amounts are wei / GLC 18-decimals) ----

    /** Per-card creator earnings available to withdraw (accrued - withdrawn), wei. */
    const creatorPendingOf = async (tokenId) => cachedRead('creatorPendingOf', [tokenId])
    /** Per-card creator earnings ever accrued (incl. withdrawn), wei. */
    const creatorAccruedOf = async (tokenId) => cachedRead('creatorAccruedOf', [tokenId])
    /** Per-card creator earnings ever withdrawn, wei. */
    const creatorWithdrawnOf = async (tokenId) => cachedRead('creatorWithdrawnOf', [tokenId])
    /** Platform-wide total creator earnings accrued (Σ creatorAccruedOf), wei. */
    const creatorTotalAccrued = async () => cachedRead('creatorTotalAccrued')
    /** Platform-wide total creator earnings withdrawn (Σ creatorWithdrawnOf), wei. */
    const creatorTotalWithdrawn = async () => cachedRead('creatorTotalWithdrawn')

    // ---- 全平台奖池统计（纯展示，均 wei / GLC 18-decimals）----
    /** 总奖池当前锁定存量（funded - won - refunded）。 */
    const totalPrizePool = async () => cachedRead('totalPrizePool')
    /** 总中奖金额（Σ payBonus 付奖，含转 pendingPayout 未落袋部分）。 */
    const totalBonusWon = async () => cachedRead('totalBonusWon')
    /** 总奖池（Σ collectForIssue 注入的奖池）。 */
    const totalPrizeFunded = async () => cachedRead('totalPrizeFunded')
    /** 总奖池退还（Σ payBonusStrict，stopCard 退未售出奖池给创建者）。 */
    const totalPrizeRefunded = async () => cachedRead('totalPrizeRefunded')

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

    /** Creator withdraws one card's accrued sale earnings (creator-only; reverts if not creator / nothing pending). */
    const withdrawCreator = async (tokenId) => {
        const [tx, status] = await write({
            account: accountAddress,
            address: poolAddress,
            abi: ScratchCardPrizePoolABI,
            functionName: 'withdrawCreator',
            args: [tokenId],
        })
        if (status === 'success') await invalidateContractReads()
        return [tx, status]
    }

    return useStableApi({
        poolAddress,
        pendingPayoutOf,
        getPrizePool,
        sellBenefitRate,
        creatorPendingOf,
        creatorAccruedOf,
        creatorWithdrawnOf,
        creatorTotalAccrued,
        creatorTotalWithdrawn,
        totalPrizePool,
        totalBonusWon,
        totalPrizeFunded,
        totalPrizeRefunded,
        setSellBenefitRate,
        claimPayout,
        withdrawCreator,
        error,
        isLoading,
        isSuccess,
        isPending,
        isConfirm,
    })
}
