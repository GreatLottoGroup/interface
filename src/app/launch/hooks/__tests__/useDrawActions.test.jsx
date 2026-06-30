import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'

const writeSpy = vi.fn(async () => ['0xtx', 'success'])
vi.mock('@/launch/hooks/write', () => ({
    default: () => ({ write: writeSpy, error: null, isLoading: false, isSuccess: false, isPending: false, isConfirm: false, status: '' }),
}))
vi.mock('@/launch/hooks/deadline', () => ({
    default: () => ({ getDeadline: async () => 8888n }),
}))
vi.mock('@/launch/lib/userRandom', () => ({
    generateUserRandomNumber: () => '0x' + 'a'.repeat(64),
}))
const fetchRevelation = vi.fn(async () => ({ providerRevelation: '0xreveal' }))
const simulateReveal = vi.fn(async () => ({ gas: 99999n }))
const buildRevealCall = vi.fn(() => ({ address: '0xentropy', abi: [], functionName: 'revealWithCallback', args: [] }))
const toPythChainId = vi.fn(() => 'base')
vi.mock('@/launch/lib/manualReveal', () => ({
    fetchRevelation: (...a) => fetchRevelation(...a),
    simulateReveal: (...a) => simulateReveal(...a),
    buildRevealCall: (...a) => buildRevealCall(...a),
    toPythChainId: (...a) => toPythChainId(...a),
}))
const readContract = vi.fn(async () => 1000n)
vi.mock('wagmi/actions', () => ({ readContract: (...a) => readContract(...a) }))
vi.mock('wagmi', () => ({ useConfig: () => ({}), useChainId: () => 31337, useAccount: () => ({ address: '0xacct' }) }))
// React Query stub (cache-contract-reads-react-query): fetchQuery passes through to queryFn
// so the fee read still calls readContract; we capture opts to assert design D6 staleTime:0.
const fetchQuerySpy = vi.fn((opts) => opts.queryFn())
vi.mock('@tanstack/react-query', () => ({
    useQueryClient: () => ({ fetchQuery: fetchQuerySpy, invalidateQueries: vi.fn() }),
}))

import useDrawActions from '../useDrawActions'

const INJECT = {
    contractAddress: '0xdraw', abi: [{ name: 'retryRequest' }],
    entropyAddress: '0xentropy', entropyProvider: '0xprov',
    payoutAddress: '0xpool', payoutAbi: [{ name: 'claimPayout' }],
}

beforeEach(() => {
    writeSpy.mockClear(); readContract.mockClear(); fetchQuerySpy.mockClear()
    fetchRevelation.mockClear(); simulateReveal.mockClear(); buildRevealCall.mockClear()
})

describe('useDrawActions.retry', () => {
    it('generates fresh random + reads fee, sends retryRequest with 1.2× value', async () => {
        readContract.mockResolvedValueOnce(1000n)
        const { result } = renderHook(() => useDrawActions(INJECT))
        const [tx, st, meta] = await result.current.retry(42)
        expect(tx).toBe('0xtx')
        expect(st).toBe('success')
        const call = writeSpy.mock.calls[0][0]
        expect(call.functionName).toBe('retryRequest')
        expect(call.args[0]).toBe(42n)            // oldSeq → BigInt
        expect(call.args[1]).toBe('0x' + 'a'.repeat(64)) // generated random
        expect(call.args[2]).toBe(8888n)          // deadline from useDeadline
        expect(call.value).toBe(1200n)            // fee 1000 × 1.2
        expect(meta.fee).toBe(1000n)
        // D6: the fee read that feeds the retry value must be fresh (staleTime:0)
        expect(fetchQuerySpy.mock.calls.at(-1)[0].staleTime).toBe(0)
    })

    it('honors caller overrides (userRandomNumber, deadline, fee, feeBudget)', async () => {
        const { result } = renderHook(() => useDrawActions(INJECT))
        const [, , meta] = await result.current.retry(7, {
            userRandomNumber: '0xCUSTOM', deadline: 1n, fee: 50n, feeBudget: 60n,
        })
        const call = writeSpy.mock.calls[0][0]
        expect(call.args[1]).toBe('0xCUSTOM')
        expect(call.args[2]).toBe(1n)
        expect(call.value).toBe(60n)              // feeBudget wins over fee×1.2
        expect(meta.fee).toBe(50n)
        expect(readContract).not.toHaveBeenCalled() // fee provided → no read
    })
})

describe('useDrawActions.reveal', () => {
    const entry = { seq: '5', userRandomNumber: '0xur', entropyProvider: '0xsnap' }

    it('fetches revelation, simulates gas, builds + sends the reveal call', async () => {
        const { result } = renderHook(() => useDrawActions(INJECT))
        const [tx, st, meta] = await result.current.reveal(entry)
        expect(tx).toBe('0xtx')
        expect(st).toBe('success')
        // uses the snapshotted provider from the entry, not the current one
        expect(fetchRevelation.mock.calls[0][0].provider).toBe('0xsnap')
        expect(meta.gas).toBe(99999n)
        expect(meta.providerRevelation).toBe('0xreveal')
    })

    it('falls back to the current entropyProvider when entry has none', async () => {
        const { result } = renderHook(() => useDrawActions(INJECT))
        await result.current.reveal({ seq: '6', userRandomNumber: '0xur' })
        expect(fetchRevelation.mock.calls[0][0].provider).toBe('0xprov')
    })
})

describe('useDrawActions.claimPayout', () => {
    it('calls claimPayout() on the payout (PrizePool) contract with no args', async () => {
        const { result } = renderHook(() => useDrawActions(INJECT))
        const [tx, st] = await result.current.claimPayout()
        expect(tx).toBe('0xtx')
        expect(st).toBe('success')
        const call = writeSpy.mock.calls[0][0]
        expect(call.address).toBe('0xpool')
        expect(call.functionName).toBe('claimPayout')
        expect(call.args).toEqual([])
    })
})
