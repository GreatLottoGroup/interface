import { describe, it, expect, vi, beforeEach } from 'vitest'

const writeSpy = vi.fn(async () => ['0xtxhash', 'success'])
vi.mock('@/launch/hooks/write', () => ({
    default: () => ({ write: writeSpy, error: null, isLoading: false, isSuccess: false, isPending: false, isConfirm: false }),
}))
const readImpl = vi.fn(async () => 0n)
vi.mock('wagmi/actions', () => ({ readContract: (_cfg, req) => readImpl(req) }))

import { renderHookWithProviders } from '../../../../../test/renderWithProviders'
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
})
