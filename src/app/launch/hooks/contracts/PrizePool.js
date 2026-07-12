import { useAccount, useChainId, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'
import { useQueryClient } from '@tanstack/react-query'

import useWrite from '@/launch/hooks/write'
import useStableApi from '@/launch/hooks/useStableApi'
import usePermit from '@/launch/hooks/permit'
import useAddress from '@/launch/hooks/address'
import useDeadline from '@/launch/hooks/deadline'

import { readKey, readKeyPrefix } from '@/launch/hooks/contracts/queryKeys'
import PrizePoolABI from '@/abi/PrizePool.json'

/**
 * Reads + writes for the instant-draw GreatLotto PrizePool (single-currency GLC,
 * no isEth). Block-pool concepts are gone; the pool is a normal + rolling double
 * ledger with per-ticket debt and a soft-pay fallback (claimPayout).
 */
export default function usePrizePool() {
    const config = useConfig()
    const chainId = useChainId()
    const queryClient = useQueryClient()
    const { address: accountAddress } = useAccount()
    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite()
    const permit = usePermit()
    const { PrizePoolContractAddress, InvestmentPositionContractAddress, getApproveSpender } = useAddress()
    const { getDeadline } = useDeadline()

    // Cache-backed read (cache-contract-reads-react-query, design D1).
    const cachedRead = (functionName, args = []) =>
        queryClient.fetchQuery({
            queryKey: readKey({ chainId, address: PrizePoolContractAddress, functionName, args }),
            queryFn: () => readContract(config, { address: PrizePoolContractAddress, abi: PrizePoolABI, functionName, args }),
        })

    // Precise unit (design D2): claim/deposit/redeem/setRate change this pool's pool/debt/
    // position reads. Invalidate this contract's read prefix.
    const invalidateContractReads = () =>
        queryClient.invalidateQueries({ queryKey: readKeyPrefix({ chainId, address: PrizePoolContractAddress }) })

    // Cross-contract invalidation (design D2): investment deposit/redeem/claimBenefit mint/burn/
    // mutate the position NFT, but the position LIST + per-position reads live on the SEPARATE
    // InvestmentPosition contract (different address → different queryKey prefix). Without this,
    // a fresh deposit's NFT wouldn't appear until the 60s cache expired (caught by e2e
    // 00-lottery-position). Invalidate BOTH the pool and the position contract on these writes.
    const invalidatePositionReads = () => {
        const tasks = [invalidateContractReads()]
        if (InvestmentPositionContractAddress) {
            tasks.push(queryClient.invalidateQueries({
                queryKey: readKeyPrefix({ chainId, address: InvestmentPositionContractAddress }),
            }))
        }
        return Promise.all(tasks)
    }

    // ============ Pool / debt reads ============

    const getNormalPoolBalance = async () => cachedRead('getNormalPoolBalance')

    const getRollingPoolBalance = async () => cachedRead('getRollingPoolBalance')

    const getTotalDebt = async () => cachedRead('getTotalDebt')

    const getDebt = async (tokenId) => cachedRead('getDebt', [tokenId])

    const pendingPayoutOf = async (user) => cachedRead('pendingPayoutOf', [user ?? accountAddress])

    // ============ Admin (DEFAULT_ADMIN_ROLE) ============

    /** Current sell benefit rate (permille, uint16). */
    const sellBenefitRate = async () => cachedRead('sellBenefitRate')

    /** setSellBenefitRate(uint16 rate) — rate is permille (‰), ≤ 50. */
    const setSellBenefitRate = async (rate) => {
        const [tx] = await write({
            account: accountAddress,
            address: PrizePoolContractAddress,
            abi: PrizePoolABI,
            functionName: 'setSellBenefitRate',
            args: [rate],
        })
        if (tx) await invalidateContractReads()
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
        if (status === 'success') await invalidateContractReads()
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
        if (tx) await invalidatePositionReads()
        return tx
    }

    // EIP-2612 permit path (open-position). `amount` is WHOLE tokens (the contract scales via
    // getAmount). `permitValue` is the WEI amount the ERC20 permit must authorize — it equals
    // getAmount(token, amount) (GLC: amount×1e18, USDC: amount×1e6), which is exactly what
    // PrizePoolBase._colletWithCoin permits on-chain. The signature MUST cover that wei value,
    // NOT the whole-token count, or the permit reverts. Callers that know the token decimals
    // pass permitValue; it falls back to `amount` only for legacy callers already passing wei.
    const investmentDepositWithSign = async (token, amount, permitValue) => {
        const deadline = await getDeadline()
        const sign = await permit.getSignMessage(token, getApproveSpender(token), permitValue ?? amount, deadline)
        if (!sign) return false
        const [tx] = await write({
            account: accountAddress,
            address: PrizePoolContractAddress,
            abi: PrizePoolABI,
            functionName: 'investmentDepositWithSign',
            args: [token, amount, deadline, sign.v, sign.r, sign.s],
        })
        if (tx) await invalidatePositionReads()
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
        if (tx) await invalidatePositionReads()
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
        if (tx) await invalidatePositionReads()
        return tx
    }

    // Total assets currently held by the contract pool.
    const getContractPool = async () => cachedRead('getContractPool')

    // Total remaining payable across all live positions.
    const getTotalPoolRemaining = async () => cachedRead('getTotalPoolRemaining')

    // ---- 全局中奖统计（纯展示，wei）----
    /** 累计应得普通奖（含未清偿 debt），wei。 */
    const getTotalNormalAwardWon = async () => cachedRead('getTotalNormalAwardWon')
    /** 累计头奖中奖额（含转 pendingPayout 未落袋部分），wei。 */
    const getTotalTopBonusWon = async () => cachedRead('getTotalTopBonusWon')

    // ---- 投资仓位聚合量（纯展示，wei）----
    /** 当前存活仓位 principal 之和（总仓位初始金额），wei。 */
    const getTotalPrincipalAlive = async () => cachedRead('getTotalPrincipalAlive')
    /** 当前未提分润之和（总仓位分润 = 合约对投资人负债），wei。 */
    const getTotalAccruedBenefit = async () => cachedRead('getTotalAccruedBenefit')

    return useStableApi({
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
        getTotalNormalAwardWon,
        getTotalTopBonusWon,
        getTotalPrincipalAlive,
        getTotalAccruedBenefit,

        error: error || permit.error,
        isLoading: isLoading || permit.isLoading,
        isSuccess: isSuccess || permit.isSuccess,
        isPending,
        isConfirm,
    })
}
