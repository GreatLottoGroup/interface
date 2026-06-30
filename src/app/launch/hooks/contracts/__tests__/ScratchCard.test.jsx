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
        ScratchCardContractAddress: '0xSCRATCH',
        ScratchCardNFTContractAddress: '0xNFT',
        ScratchCardPrizePoolContractAddress: '0xSCPOOL',
        getApproveSpender: () => '0xspender',
    }),
}))
vi.mock('@/launch/hooks/deadline', () => ({
    default: () => ({ getDeadline: async () => 7777n }),
}))
vi.mock('@/launch/lib/userRandom', () => ({
    generateUserRandomNumber: () => '0x' + 'b'.repeat(64),
}))
const readContract = vi.fn(async () => 0n)
vi.mock('wagmi/actions', () => ({ readContract: (_c, req) => readContract(req) }))
vi.mock('wagmi', () => ({
    useConfig: () => ({}),
    useChainId: () => 31337,
    useAccount: () => ({ address: '0xacct' }),
}))

// React Query stub (cache-contract-reads-react-query): fetchQuery runs the queryFn straight
// through (no real cache) so the existing "readContract called with functionName X" checks
// still hold; we capture per-call opts to assert design D6 fresh reads (staleTime:0).
// invalidateQueries is a spy so write paths can assert design D2 precise invalidation.
const fetchQuerySpy = vi.fn((opts) => opts.queryFn())
const invalidateSpy = vi.fn(async () => {})
vi.mock('@tanstack/react-query', () => ({
    useQueryClient: () => ({ fetchQuery: fetchQuerySpy, invalidateQueries: invalidateSpy }),
}))

import useScratchCard from '../ScratchCard'

beforeEach(() => {
    writeSpy.mockClear(); readContract.mockClear(); getSignMessage.mockClear()
    fetchQuerySpy.mockClear(); invalidateSpy.mockClear()
    getSignMessage.mockResolvedValue({ v: 27, r: '0xr', s: '0xs' })
})

/** opts passed to fetchQuery for the read whose queryKey functionName === fn (last segment-1). */
const fetchOptsFor = (fn) =>
    fetchQuerySpy.mock.calls.map((c) => c[0]).find((o) => o.queryKey?.[3] === fn)

const fnOf = (i = 0) => writeSpy.mock.calls[i][0].functionName
const argsOf = (i = 0) => writeSpy.mock.calls[i][0].args

describe('useScratchCard — reads', () => {
    it.each([
        ['getCardOverview', (h) => h.getCardOverview(1n), 'getCardOverview'],
        ['getCardOverviewBatch', (h) => h.getCardOverviewBatch([1n, 2n]), 'getCardOverviewBatch'],
        ['getPrizePool', (h) => h.getPrizePool(1n), 'getPrizePool'],
        ['remainingCards', (h) => h.remainingCards(1n), 'remainingCards'],
        ['pendingCount', (h) => h.pendingCount(1n), 'pendingCount'],
        ['awardRemaining', (h) => h.awardRemaining(1n), 'awardRemaining'],
        ['pendingDraw', (h) => h.pendingDraw(5n), 'pendingDraw'],
        ['getEntropyFee', (h) => h.getEntropyFee(), 'getEntropyFee'],
        ['callbackGasLimit', (h) => h.callbackGasLimit(), 'callbackGasLimit'],
        ['entropyTimeout', (h) => h.entropyTimeout(), 'entropyTimeout'],
        ['entropyProvider', (h) => h.entropyProvider(), 'entropyProvider'],
    ])('%s reads the right function on the ScratchCard address', async (_n, call, fn) => {
        const { result } = renderHook(() => useScratchCard())
        await call(result.current)
        const req = readContract.mock.calls[0][0]
        expect(req.functionName).toBe(fn)
        expect(req.address).toBe('0xSCRATCH')
    })
})

describe('useScratchCard — entropy governance writes', () => {
    it('setEntropyProvider / setCallbackGasLimit / setEntropyTimeout', async () => {
        const { result } = renderHook(() => useScratchCard())
        expect(await result.current.setEntropyProvider('0xnew')).toBe('0xtx')
        expect(fnOf(0)).toBe('setEntropyProvider')
        expect(argsOf(0)).toEqual(['0xnew'])

        await result.current.setCallbackGasLimit(3_000_000n)
        expect(fnOf(1)).toBe('setCallbackGasLimit')

        await result.current.setEntropyTimeout(3600n)
        expect(fnOf(2)).toBe('setEntropyTimeout')
    })
})

describe('useScratchCard — issue / buy', () => {
    it('issueScratchCard backfills deadline via getDeadline when sentinel 0n', async () => {
        const { result } = renderHook(() => useScratchCard())
        await result.current.issueScratchCard({ payToken: '0xtok', deadline: 0n })
        expect(fnOf(0)).toBe('issueScratchCard')
        expect(argsOf(0)[0].deadline).toBe(7777n) // backfilled
    })

    it('issueScratchCard keeps a caller-supplied positive deadline', async () => {
        const { result } = renderHook(() => useScratchCard())
        await result.current.issueScratchCard({ payToken: '0xtok', deadline: 500n })
        expect(argsOf(0)[0].deadline).toBe(500n)
    })

    it('issueScratchCardWithSign signs then submits v/r/s', async () => {
        const { result } = renderHook(() => useScratchCard())
        const out = await result.current.issueScratchCardWithSign({ payToken: '0xtok', deadline: 0n }, 1000n)
        expect(getSignMessage).toHaveBeenCalled()
        expect(fnOf(0)).toBe('issueScratchCardWithSign')
        expect(argsOf(0).slice(1)).toEqual([27, '0xr', '0xs'])
        expect(out).toEqual(['0xtx', 'success'])
    })

    it('issueScratchCardWithSign returns false when the user rejects the signature', async () => {
        getSignMessage.mockResolvedValueOnce(undefined)
        const { result } = renderHook(() => useScratchCard())
        const out = await result.current.issueScratchCardWithSign({ payToken: '0xtok' }, 1000n)
        expect(out).toBe(false)
        expect(writeSpy).not.toHaveBeenCalled()
    })

    it('buyScratchCard / buyScratchCardWithSign', async () => {
        const { result } = renderHook(() => useScratchCard())
        await result.current.buyScratchCard({ payToken: '0xtok', deadline: 1n })
        expect(fnOf(0)).toBe('buyScratchCard')

        await result.current.buyScratchCardWithSign({ payToken: '0xtok' }, 50n)
        expect(fnOf(1)).toBe('buyScratchCardWithSign')
    })

    it('buyScratchCard invalidates ScratchCard + sibling NFT/PrizePool reads on success (D2, cross-contract)', async () => {
        const { result } = renderHook(() => useScratchCard())
        await result.current.buyScratchCard({ payToken: '0xtok', deadline: 1n })
        // A card op spans 3 contracts: card views (ScratchCard), held-Card balance/lists (NFT),
        // prize pool (PrizePool). All three prefixes must be invalidated (code-review round 2).
        const prefixes = invalidateSpy.mock.calls.map((c) => c[0].queryKey)
        expect(prefixes).toContainEqual(['contract-read', '31337', '0xscratch'])
        expect(prefixes).toContainEqual(['contract-read', '31337', '0xnft'])
        expect(prefixes).toContainEqual(['contract-read', '31337', '0xscpool'])
    })

    it('issueScratchCard invalidates (so the new Card appears in NFT-backed card lists)', async () => {
        const { result } = renderHook(() => useScratchCard())
        await result.current.issueScratchCard({ payToken: '0xtok', deadline: 1n })
        const prefixes = invalidateSpy.mock.calls.map((c) => c[0].queryKey)
        expect(prefixes).toContainEqual(['contract-read', '31337', '0xnft'])
    })

    it('buyScratchCard does NOT invalidate when the write does not succeed (D2)', async () => {
        writeSpy.mockResolvedValueOnce(['0xtx', 'reverted'])
        const { result } = renderHook(() => useScratchCard())
        await result.current.buyScratchCard({ payToken: '0xtok', deadline: 1n })
        expect(invalidateSpy).not.toHaveBeenCalled()
    })

    it('buyScratchCardWithSign returns false on rejected signature', async () => {
        getSignMessage.mockResolvedValueOnce(null)
        const { result } = renderHook(() => useScratchCard())
        expect(await result.current.buyScratchCardWithSign({ payToken: '0xtok' }, 50n)).toBe(false)
    })
})

describe('useScratchCard — draw paths (fee buffer 1.3×)', () => {
    it('draw reads fee, applies 1.3× buffer, generates random', async () => {
        readContract.mockResolvedValueOnce(1000n) // getEntropyFee
        const { result } = renderHook(() => useScratchCard())
        const [tx, st, meta] = await result.current.draw(1n, 3n)
        expect(tx).toBe('0xtx'); expect(st).toBe('success')
        const call = writeSpy.mock.calls[0][0]
        expect(call.functionName).toBe('draw')
        expect(call.args).toEqual([1n, 3n, '0x' + 'b'.repeat(64), 7777n])
        expect(call.value).toBe(1300n) // 1000 + 3*1000/10
        expect(meta.fee).toBe(1000n)
    })

    it('getEntropyFee is a fresh read — staleTime 0 (D6): a stale quote could under-fund draw', async () => {
        const { result } = renderHook(() => useScratchCard())
        await result.current.getEntropyFee()
        const opts = fetchOptsFor('getEntropyFee')
        expect(opts).toBeDefined()
        expect(opts.staleTime).toBe(0)
    })

    it('weak-time-sensitive reads inherit the default staleTime (no override)', async () => {
        const { result } = renderHook(() => useScratchCard())
        await result.current.entropyTimeout()
        const opts = fetchOptsFor('entropyTimeout')
        expect(opts).toBeDefined()
        expect(opts.staleTime).toBeUndefined()
    })

    it('draw honors explicit fee/feeBudget/userRandomNumber/deadline (no read)', async () => {
        const { result } = renderHook(() => useScratchCard())
        const [, , meta] = await result.current.draw(1n, 1n, {
            fee: 10n, feeBudget: 12n, userRandomNumber: '0xUR', deadline: 9n,
        })
        const call = writeSpy.mock.calls[0][0]
        expect(call.args[2]).toBe('0xUR')
        expect(call.args[3]).toBe(9n)
        expect(call.value).toBe(12n)
        expect(meta.fee).toBe(10n)
        expect(readContract).not.toHaveBeenCalled()
    })

    it('buyAndDraw + buyAndDrawWithSign include value + userRandom', async () => {
        readContract.mockResolvedValue(500n)
        const { result } = renderHook(() => useScratchCard())
        await result.current.buyAndDraw({ payToken: '0xtok', deadline: 2n })
        expect(fnOf(0)).toBe('buyAndDraw')
        expect(writeSpy.mock.calls[0][0].value).toBe(650n) // 500×1.3

        const out = await result.current.buyAndDrawWithSign({ payToken: '0xtok' }, 99n, { fee: 100n })
        expect(fnOf(1)).toBe('buyAndDrawWithSign')
        expect(out[0]).toBe('0xtx')
        expect(out[1]).toBe('success')
        expect(out[2].fee).toBe(100n)
    })

    it('buyAndDrawWithSign returns false on rejected signature', async () => {
        getSignMessage.mockResolvedValueOnce(false)
        const { result } = renderHook(() => useScratchCard())
        expect(await result.current.buyAndDrawWithSign({ payToken: '0xtok' }, 1n, { fee: 1n })).toBe(false)
    })
})

describe('useScratchCard — stopCard + feeWithBuffer edge', () => {
    it('stopCard passes [tokenId, deadline]', async () => {
        const { result } = renderHook(() => useScratchCard())
        await result.current.stopCard(9n)
        expect(fnOf(0)).toBe('stopCard')
        expect(argsOf(0)).toEqual([9n, 7777n])
    })

    it('draw passes a non-bigint fee through feeWithBuffer unchanged (defensive branch)', async () => {
        const { result } = renderHook(() => useScratchCard())
        // fee provided as a number → feeWithBuffer returns it as-is (no bigint math)
        const [, , meta] = await result.current.draw(1n, 1n, { fee: 42 })
        expect(meta.value).toBe(42)
    })
})
