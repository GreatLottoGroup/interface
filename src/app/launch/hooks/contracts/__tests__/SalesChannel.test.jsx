import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'

const writeSpy = vi.fn(async () => ['0xtx', 'success'])
vi.mock('@/launch/hooks/write', () => ({
    default: () => ({ write: writeSpy, error: null, isLoading: false, isSuccess: false, isPending: false, isConfirm: false }),
}))
vi.mock('@/launch/hooks/address', () => ({
    default: () => ({ SalesChannelContractAddress: '0xCHAN' }),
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

import useSalesChannel from '../SalesChannel'

beforeEach(() => { writeSpy.mockClear(); readContract.mockReset(); readContract.mockResolvedValue(0n) })

describe('useSalesChannel — reads', () => {
    it('getChannelByAddr defaults to the connected account', async () => {
        const { result } = renderHook(() => useSalesChannel())
        await result.current.getChannelByAddr()
        expect(readContract.mock.calls[0][0].functionName).toBe('getChannelByAddr')
        expect(readContract.mock.calls[0][0].args).toEqual(['0xacct'])
    })

    it.each([
        ['getChannelById', (h) => h.getChannelById(3n), 'getChannelById', [3n]],
        ['getChannelCount', (h) => h.getChannelCount(), 'getChannelCount', []],
        ['getChannelsPaged', (h) => h.getChannelsPaged(0n, 20n), 'getChannelsPaged', [0n, 20n]],
        ['pendingOf', (h) => h.pendingOf(1n), 'pendingOf', [1n]],
        ['accruedOf', (h) => h.accruedOf(1n), 'accruedOf', [1n]],
        ['withdrawnOf', (h) => h.withdrawnOf(1n), 'withdrawnOf', [1n]],
        ['totalAccrued', (h) => h.totalAccrued(), 'totalAccrued', []],
        ['totalWithdrawn', (h) => h.totalWithdrawn(), 'totalWithdrawn', []],
    ])('%s', async (_n, call, fn, args) => {
        const { result } = renderHook(() => useSalesChannel())
        await call(result.current)
        expect(readContract.mock.calls[0][0].functionName).toBe(fn)
        expect(readContract.mock.calls[0][0].args).toEqual(args)
        expect(readContract.mock.calls[0][0].address).toBe('0xCHAN')
    })
})

describe('useSalesChannel — writes', () => {
    it('registerChannel / changeChannelName append a deadline; withdraw is arg-less', async () => {
        const { result } = renderHook(() => useSalesChannel())
        expect(await result.current.registerChannel('Acme')).toBe('0xtx')
        expect(writeSpy.mock.calls[0][0].args).toEqual(['Acme', 7777n])

        await result.current.changeChannelName('NewName')
        expect(writeSpy.mock.calls[1][0].functionName).toBe('changeChannelName')
        expect(writeSpy.mock.calls[1][0].args).toEqual(['NewName', 7777n])

        await result.current.withdraw()
        expect(writeSpy.mock.calls[2][0].functionName).toBe('withdraw')
        expect(writeSpy.mock.calls[2][0].args).toEqual([])
    })
})
