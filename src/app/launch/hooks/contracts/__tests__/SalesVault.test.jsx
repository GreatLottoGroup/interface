import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'

const writeSpy = vi.fn(async () => ['0xtx', 'success'])
vi.mock('@/launch/hooks/write', () => ({
    default: () => ({ write: writeSpy, error: null, isLoading: false, isSuccess: false, isPending: false, isConfirm: false }),
}))
vi.mock('@/launch/hooks/address', () => ({
    default: () => ({ SalesVaultContractAddress: '0xVAULT' }),
}))
const readContract = vi.fn(async () => 0n)
vi.mock('wagmi/actions', () => ({ readContract: (_c, req) => readContract(req) }))
vi.mock('wagmi', () => ({ useConfig: () => ({}), useChainId: () => 31337, useAccount: () => ({ address: '0xacct' }) }))
const fetchQuerySpy = vi.fn((opts) => opts.queryFn())
const invalidateSpy = vi.fn(async () => {})
vi.mock('@tanstack/react-query', () => ({
    useQueryClient: () => ({ fetchQuery: fetchQuerySpy, invalidateQueries: invalidateSpy }),
}))

import useSalesVault from '../SalesVault'

beforeEach(() => { writeSpy.mockClear(); readContract.mockReset(); readContract.mockResolvedValue(0n) })

describe('useSalesVault — ERC4626 reads', () => {
    it('sharesOf reads balanceOf, defaulting to account', async () => {
        const { result } = renderHook(() => useSalesVault())
        await result.current.sharesOf()
        expect(readContract.mock.calls[0][0].functionName).toBe('balanceOf')
        expect(readContract.mock.calls[0][0].args).toEqual(['0xacct'])
    })

    it.each([
        ['totalSupply', (h) => h.totalSupply(), 'totalSupply', []],
        ['totalAssets', (h) => h.totalAssets(), 'totalAssets', []],
        ['convertToAssets', (h) => h.convertToAssets(5n), 'convertToAssets', [5n]],
        ['previewRedeem', (h) => h.previewRedeem(5n), 'previewRedeem', [5n]],
        ['assetAddress', (h) => h.assetAddress(), 'asset', []],
    ])('%s', async (_n, call, fn, args) => {
        const { result } = renderHook(() => useSalesVault())
        await call(result.current)
        expect(readContract.mock.calls[0][0].functionName).toBe(fn)
        expect(readContract.mock.calls[0][0].args).toEqual(args)
    })

    it('maxMint / maxDeposit default the address to account', async () => {
        const { result } = renderHook(() => useSalesVault())
        await result.current.maxMint()
        expect(readContract.mock.calls[0][0].args).toEqual(['0xacct'])
        readContract.mockClear()
        await result.current.maxDeposit('0xother')
        expect(readContract.mock.calls[0][0].args).toEqual(['0xother'])
    })
})

describe('useSalesVault — writes (receiver/owner defaulting)', () => {
    it('deposit defaults receiver to account', async () => {
        const { result } = renderHook(() => useSalesVault())
        await result.current.deposit(100n)
        expect(writeSpy.mock.calls[0][0].functionName).toBe('deposit')
        expect(writeSpy.mock.calls[0][0].args).toEqual([100n, '0xacct'])
    })

    it('mintShares uses the mint() function', async () => {
        const { result } = renderHook(() => useSalesVault())
        await result.current.mintShares(5n, '0xrecv')
        expect(writeSpy.mock.calls[0][0].functionName).toBe('mint')
        expect(writeSpy.mock.calls[0][0].args).toEqual([5n, '0xrecv'])
    })

    it('redeem defaults both receiver and owner to account', async () => {
        const { result } = renderHook(() => useSalesVault())
        await result.current.redeem(3n)
        expect(writeSpy.mock.calls[0][0].functionName).toBe('redeem')
        expect(writeSpy.mock.calls[0][0].args).toEqual([3n, '0xacct', '0xacct'])
    })

    it('adminMint targets adminMint()', async () => {
        const { result } = renderHook(() => useSalesVault())
        const tx = await result.current.adminMint(9n, '0xto')
        expect(tx).toBe('0xtx')
        expect(writeSpy.mock.calls[0][0].functionName).toBe('adminMint')
        expect(writeSpy.mock.calls[0][0].args).toEqual([9n, '0xto'])
    })
})
