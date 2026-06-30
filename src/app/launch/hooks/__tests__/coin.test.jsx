import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { WagmiProvider } from 'wagmi'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const writeSpy = vi.fn(async () => ['0xtxhash', 'success'])
vi.mock('@/launch/hooks/write', () => ({
    default: () => ({ write: writeSpy, error: null, isLoading: false, isSuccess: false, isPending: false, isConfirm: false }),
}))
const readImpl = vi.fn(async () => 0n)
vi.mock('wagmi/actions', () => ({ readContract: (_cfg, req) => readImpl(req) }))

import { renderHookWithProviders, makeWagmiConfig } from '../../../../../test/renderWithProviders'
import useCoin from '../coin'

const COIN = '0xc01n00000000000000000000000000000000c01n'

beforeEach(() => { writeSpy.mockClear(); readImpl.mockClear() })

describe('useCoin', () => {
    it('increaseAllowance approves spender for amount against the bound coin', async () => {
        const { result } = renderHookWithProviders(() => useCoin(COIN), { chainId: 31337 })
        const tx = await result.current.increaseAllowance('0xspender', 100n)
        expect(tx).toBe('0xtxhash')
        const call = writeSpy.mock.calls[0][0]
        expect(call.functionName).toBe('approve')
        expect(call.address).toBe(COIN)
        expect(call.args).toEqual(['0xspender', 100n])
    })

    it('increaseAllowance honors an explicit addr/abi override', async () => {
        const { result } = renderHookWithProviders(() => useCoin(COIN), { chainId: 31337 })
        const customAbi = [{ type: 'function', name: 'approve' }]
        await result.current.increaseAllowance('0xspender', 5n, '0xOTHER', customAbi)
        const call = writeSpy.mock.calls[0][0]
        expect(call.address).toBe('0xOTHER')
        expect(call.abi).toBe(customAbi)
    })

    it('getAllowance reads allowance(account, to)', async () => {
        readImpl.mockResolvedValueOnce(42n)
        const { result } = renderHookWithProviders(() => useCoin(COIN), { chainId: 31337 })
        const out = await result.current.getAllowance('0xspender')
        expect(out).toBe(42n)
        const req = readImpl.mock.calls[0][0]
        expect(req.functionName).toBe('allowance')
        expect(req.address).toBe(COIN)
    })

    it('getBalance reads balanceOf(owner) and accepts an addr override', async () => {
        readImpl.mockResolvedValueOnce(7n)
        const { result } = renderHookWithProviders(() => useCoin(COIN), { chainId: 31337 })
        const out = await result.current.getBalance('0xowner', '0xOTHER')
        expect(out).toBe(7n)
        const req = readImpl.mock.calls[0][0]
        expect(req.functionName).toBe('balanceOf')
        expect(req.address).toBe('0xOTHER')
        expect(req.args).toEqual(['0xowner'])
    })

    it('totalSupply reads totalSupply()', async () => {
        readImpl.mockResolvedValueOnce(1000n)
        const { result } = renderHookWithProviders(() => useCoin(COIN), { chainId: 31337 })
        const out = await result.current.totalSupply()
        expect(out).toBe(1000n)
        expect(readImpl.mock.calls[0][0].functionName).toBe('totalSupply')
    })

    // design D6: the post-approve allowance re-read must NOT be served from the 60s cache, or
    // it would gate the spend on a stale value. Built on a real QueryClient with a long
    // staleTime (mirrors production) so we can observe a genuine cache HIT for the default read
    // and a cache BYPASS for the fresh read.
    it('getAllowance fresh:true bypasses cache; default rides the staleTime cache (D6)', async () => {
        let chainAllowance = 5n
        readImpl.mockImplementation(async (req) =>
            req.functionName === 'allowance' ? chainAllowance : 0n)

        const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } })
        const config = makeWagmiConfig({ chainId: 31337 })
        const wrapper = ({ children }) => (
            <WagmiProvider config={config}>
                <QueryClientProvider client={qc}>{children}</QueryClientProvider>
            </WagmiProvider>
        )
        const { result } = renderHook(() => useCoin(COIN), { wrapper })

        // 1) display read → caches 5n
        expect(await result.current.getAllowance('0xspender')).toBe(5n)
        const reads1 = readImpl.mock.calls.filter((c) => c[0].functionName === 'allowance').length

        chainAllowance = 100n // allowance bumps, as after an approve tx

        // 2) default read within staleTime → served from cache, still 5n, no new chain read
        expect(await result.current.getAllowance('0xspender')).toBe(5n)
        const reads2 = readImpl.mock.calls.filter((c) => c[0].functionName === 'allowance').length
        expect(reads2).toBe(reads1)

        // 3) fresh read → bypasses cache, sees the new 100n
        expect(await result.current.getAllowance('0xspender', null, { fresh: true })).toBe(100n)
        const reads3 = readImpl.mock.calls.filter((c) => c[0].functionName === 'allowance').length
        expect(reads3).toBe(reads1 + 1)
    })
})
