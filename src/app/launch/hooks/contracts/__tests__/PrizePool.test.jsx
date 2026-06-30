import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'

const writeSpy = vi.fn(async () => ['0xtx', 'success'])
vi.mock('@/launch/hooks/write', () => ({
    default: () => ({ write: writeSpy, error: null, isLoading: false, isSuccess: false, isPending: false, isConfirm: false }),
}))
const getSignMessage = vi.fn(async () => ({ v: 27, r: '0xr', s: '0xs' }))
vi.mock('@/launch/hooks/permit', () => ({
    default: () => ({ getSignMessage, error: null, isLoading: false, isSuccess: false }),
}))
vi.mock('@/launch/hooks/address', () => ({
    default: () => ({
        PrizePoolContractAddress: '0xPOOL',
        InvestmentPositionContractAddress: '0xPOS',
        getApproveSpender: () => '0xspender',
    }),
}))
vi.mock('@/launch/hooks/deadline', () => ({ default: () => ({ getDeadline: async () => 7777n }) }))
const readContract = vi.fn(async () => 0n)
vi.mock('wagmi/actions', () => ({ readContract: (_c, req) => readContract(req) }))
vi.mock('wagmi', () => ({ useConfig: () => ({}), useChainId: () => 31337, useAccount: () => ({ address: '0xacct' }) }))
const fetchQuerySpy = vi.fn((opts) => opts.queryFn())
const invalidateSpy = vi.fn(async () => {})
vi.mock('@tanstack/react-query', () => ({
    useQueryClient: () => ({ fetchQuery: fetchQuerySpy, invalidateQueries: invalidateSpy }),
}))

import usePrizePool from '../PrizePool'

beforeEach(() => {
    writeSpy.mockClear(); readContract.mockReset(); readContract.mockResolvedValue(0n)
    getSignMessage.mockClear(); getSignMessage.mockResolvedValue({ v: 27, r: '0xr', s: '0xs' })
    invalidateSpy.mockClear()
})

// design D2 cross-contract invalidation — regression guard for e2e 00-lottery-position:
// investment writes mutate the position NFT on the SEPARATE InvestmentPosition contract, so
// invalidation must hit BOTH that contract's read prefix AND the pool's, or a fresh deposit's
// NFT wouldn't surface until the 60s cache expired.
describe('usePrizePool — investment writes invalidate the position contract too (D2)', () => {
    const prefixes = () => invalidateSpy.mock.calls.map((c) => c[0].queryKey)
    const hits = (addr) => prefixes().some((k) => k[0] === 'contract-read' && k[2] === addr)

    it('investmentDeposit invalidates both pool (0xpool) and position (0xpos) reads', async () => {
        const { result } = renderHook(() => usePrizePool())
        await result.current.investmentDeposit('0xtok', 100n)
        expect(hits('0xpool')).toBe(true)
        expect(hits('0xpos')).toBe(true)
    })

    it('investmentRedeem / claimBenefit also invalidate the position contract', async () => {
        const { result } = renderHook(() => usePrizePool())
        await result.current.investmentRedeem(1n)
        expect(hits('0xpos')).toBe(true)
        invalidateSpy.mockClear()
        await result.current.claimBenefit(1n)
        expect(hits('0xpos')).toBe(true)
    })

    it('non-investment writes (claimPayout) do NOT touch the position contract', async () => {
        const { result } = renderHook(() => usePrizePool())
        await result.current.claimPayout()
        expect(hits('0xpool')).toBe(true)
        expect(hits('0xpos')).toBe(false)
    })
})

describe('usePrizePool — reads', () => {
    it.each([
        ['getNormalPoolBalance', (h) => h.getNormalPoolBalance(), 'getNormalPoolBalance', []],
        ['getRollingPoolBalance', (h) => h.getRollingPoolBalance(), 'getRollingPoolBalance', []],
        ['getTotalDebt', (h) => h.getTotalDebt(), 'getTotalDebt', []],
        ['getDebt', (h) => h.getDebt(1n), 'getDebt', [1n]],
        ['sellBenefitRate', (h) => h.sellBenefitRate(), 'sellBenefitRate', []],
        ['getContractPool', (h) => h.getContractPool(), 'getContractPool', []],
        ['getTotalPoolRemaining', (h) => h.getTotalPoolRemaining(), 'getTotalPoolRemaining', []],
    ])('%s', async (_n, call, fn, args) => {
        const { result } = renderHook(() => usePrizePool())
        await call(result.current)
        expect(readContract.mock.calls[0][0].functionName).toBe(fn)
        expect(readContract.mock.calls[0][0].args ?? []).toEqual(args)
        expect(readContract.mock.calls[0][0].address).toBe('0xPOOL')
    })

    it('pendingPayoutOf defaults to the connected account', async () => {
        const { result } = renderHook(() => usePrizePool())
        await result.current.pendingPayoutOf()
        expect(readContract.mock.calls[0][0].args).toEqual(['0xacct'])
    })
})

describe('usePrizePool — writes', () => {
    it('setSellBenefitRate / claimPayout', async () => {
        const { result } = renderHook(() => usePrizePool())
        expect(await result.current.setSellBenefitRate(50n)).toBe('0xtx')
        expect(writeSpy.mock.calls[0][0].functionName).toBe('setSellBenefitRate')

        const [tx, st] = await result.current.claimPayout()
        expect([tx, st]).toEqual(['0xtx', 'success'])
        expect(writeSpy.mock.calls[1][0].args).toEqual([])
    })

    it('investmentDeposit backfills deadline via getDeadline when omitted', async () => {
        const { result } = renderHook(() => usePrizePool())
        await result.current.investmentDeposit('0xtok', 100n)
        expect(writeSpy.mock.calls[0][0].functionName).toBe('investmentDeposit')
        expect(writeSpy.mock.calls[0][0].args).toEqual(['0xtok', 100n, 7777n])
    })

    it('investmentDeposit keeps an explicit deadline', async () => {
        const { result } = renderHook(() => usePrizePool())
        await result.current.investmentDeposit('0xtok', 100n, 9n)
        expect(writeSpy.mock.calls[0][0].args[2]).toBe(9n)
    })

    it('investmentDepositWithSign signs then submits token/amount/deadline/v/r/s', async () => {
        const { result } = renderHook(() => usePrizePool())
        const tx = await result.current.investmentDepositWithSign('0xtok', 100n)
        expect(tx).toBe('0xtx')
        expect(getSignMessage).toHaveBeenCalled()
        const call = writeSpy.mock.calls[0][0]
        expect(call.functionName).toBe('investmentDepositWithSign')
        expect(call.args).toEqual(['0xtok', 100n, 7777n, 27, '0xr', '0xs'])
    })

    it('investmentDepositWithSign returns false on rejected signature', async () => {
        getSignMessage.mockResolvedValueOnce(null)
        const { result } = renderHook(() => usePrizePool())
        expect(await result.current.investmentDepositWithSign('0xtok', 1n)).toBe(false)
    })

    it('claimBenefit(positionId) writes claimBenefit', async () => {
        const { result } = renderHook(() => usePrizePool())
        await result.current.claimBenefit(3n)
        expect(writeSpy.mock.calls[0][0].functionName).toBe('claimBenefit')
        expect(writeSpy.mock.calls[0][0].args).toEqual([3n])
    })

    it('investmentRedeem backfills deadline; keeps explicit', async () => {
        const { result } = renderHook(() => usePrizePool())
        await result.current.investmentRedeem(3n)
        expect(writeSpy.mock.calls[0][0].args).toEqual([3n, 7777n])
        await result.current.investmentRedeem(4n, 5n)
        expect(writeSpy.mock.calls[1][0].args).toEqual([4n, 5n])
    })
})
