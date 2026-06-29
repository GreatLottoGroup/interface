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

    it('pendingPayoutOf defaults to the connected account when user omitted', async () => {
        const { result } = renderHookWithProviders(() => useScratchCardPrizePool(), { chainId: 31337 })
        await result.current.pendingPayoutOf()
        // mock connector isn't connected → account is undefined, but the arg slot is threaded
        expect(readImpl.mock.calls[0][0].functionName).toBe('pendingPayoutOf')
        expect(readImpl.mock.calls[0][0].args).toHaveLength(1)
    })

    it('getPrizePool(tokenId) reads getPrizePool', async () => {
        const { result } = renderHookWithProviders(() => useScratchCardPrizePool(), { chainId: 31337 })
        await result.current.getPrizePool(7n)
        expect(readImpl.mock.calls[0][0].functionName).toBe('getPrizePool')
        expect(readImpl.mock.calls[0][0].args).toEqual([7n])
    })

    it('sellBenefitRate reads sellBenefitRate (no args)', async () => {
        const { result } = renderHookWithProviders(() => useScratchCardPrizePool(), { chainId: 31337 })
        await result.current.sellBenefitRate()
        expect(readImpl.mock.calls[0][0].functionName).toBe('sellBenefitRate')
    })

    it('setSellBenefitRate(rate) writes setSellBenefitRate', async () => {
        const { result } = renderHookWithProviders(() => useScratchCardPrizePool(), { chainId: 31337 })
        const tx = await result.current.setSellBenefitRate(50n)
        expect(tx).toBe('0xtxhash')
        expect(writeSpy.mock.calls[0][0].functionName).toBe('setSellBenefitRate')
        expect(writeSpy.mock.calls[0][0].args).toEqual([50n])
    })

    it('poolAddress resolves to a deployed address (falls back to generic PrizePool)', () => {
        const { result } = renderHookWithProviders(() => useScratchCardPrizePool(), { chainId: 31337 })
        expect(result.current.poolAddress).toMatch(/^0x[0-9a-fA-F]{40}$/)
    })
})
