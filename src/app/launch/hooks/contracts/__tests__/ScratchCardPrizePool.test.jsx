import { describe, it, expect, vi, beforeEach } from 'vitest'

const writeSpy = vi.fn(async () => ['0xtxhash', 'success'])
vi.mock('@/launch/hooks/write', () => ({
    default: () => ({ write: writeSpy, error: null, isLoading: false, isSuccess: false, isPending: false, isConfirm: false }),
}))
const readImpl = vi.fn(async () => 0n)
vi.mock('wagmi/actions', () => ({ readContract: (_cfg, req) => readImpl(req) }))

import { renderHookWithProviders } from '../../../../../../test/renderWithProviders'
import useScratchCardPrizePool from '../ScratchCardPrizePool'

beforeEach(() => { writeSpy.mockClear(); readImpl.mockClear() })

describe('useScratchCardPrizePool — separate PrizePool, single-currency', () => {
    it('claimPayout takes no params', async () => {
        const { result } = renderHookWithProviders(() => useScratchCardPrizePool(), { chainId: 31337 })
        await result.current.claimPayout()
        const call = writeSpy.mock.calls[0][0]
        expect(call.functionName).toBe('claimPayout')
        expect(call.args).toEqual([])
    })

    it('pendingPayoutOf passes only the user (no isEth)', async () => {
        const { result } = renderHookWithProviders(() => useScratchCardPrizePool(), { chainId: 31337 })
        await result.current.pendingPayoutOf('0xuser')
        const req = readImpl.mock.calls[0][0]
        expect(req.functionName).toBe('pendingPayoutOf')
        expect(req.args).toEqual(['0xuser'])
    })
})
