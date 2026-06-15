import { describe, it, expect, vi, beforeEach } from 'vitest'

const writeSpy = vi.fn(async () => ['0xtxhash', 'success'])
vi.mock('@/launch/hooks/write', () => ({
    default: () => ({ write: writeSpy, error: null, isLoading: false, isSuccess: false, isPending: false, isConfirm: false }),
}))
vi.mock('@/launch/hooks/permit', () => ({
    default: () => ({ getSignMessage: vi.fn(), error: null, isLoading: false, isSuccess: false }),
}))

// readContract dispatcher keyed by functionName.
const readImpl = vi.fn()
vi.mock('wagmi/actions', () => ({ readContract: (_cfg, req) => readImpl(req) }))

import { renderHookWithProviders } from '../../../../../../test/renderWithProviders'
import usePrizePool from '../PrizePool'
import useGreatLottoNft from '../GreatLottoNft'

beforeEach(() => { writeSpy.mockClear(); readImpl.mockReset() })

describe('usePrizePool — instant-draw surface', () => {
    it('claimPayout sends no args (single-currency, no isEth)', async () => {
        const { result } = renderHookWithProviders(() => usePrizePool(), { chainId: 31337 })
        await result.current.claimPayout()
        const call = writeSpy.mock.calls[0][0]
        expect(call.functionName).toBe('claimPayout')
        expect(call.args).toEqual([])
    })

    it('pool reads call the new no-arg getters', async () => {
        readImpl.mockResolvedValue(123n)
        const { result } = renderHookWithProviders(() => usePrizePool(), { chainId: 31337 })
        expect(await result.current.getNormalPoolBalance()).toBe(123n)
        expect(await result.current.getRollingPoolBalance()).toBe(123n)
        expect(await result.current.getTotalDebt()).toBe(123n)
        const fns = readImpl.mock.calls.map((c) => c[0].functionName)
        expect(fns).toEqual(['getNormalPoolBalance', 'getRollingPoolBalance', 'getTotalDebt'])
    })
})

describe('useGreatLottoNft.listTicketsByOwner — C3 view with enumeration fallback', () => {
    it('uses getTicketsByOwner batch view when available', async () => {
        readImpl.mockImplementation(async (req) => {
            if (req.functionName === 'getTicketsByOwner') return [{ tokenId: 1n }, { tokenId: 2n }]
            throw new Error('unexpected ' + req.functionName)
        })
        const { result } = renderHookWithProviders(() => useGreatLottoNft(), { chainId: 31337 })
        const out = await result.current.listTicketsByOwner('0xowner')
        expect(out).toHaveLength(2)
        expect(readImpl.mock.calls.map((c) => c[0].functionName)).toContain('getTicketsByOwner')
    })

    it('falls back to balanceOf + tokenOfOwnerByIndex + getTicket when the view is absent', async () => {
        readImpl.mockImplementation(async (req) => {
            switch (req.functionName) {
                case 'getTicketsByOwner': throw new Error('not in ABI')
                case 'balanceOf': return 2n
                case 'tokenOfOwnerByIndex': return req.args[1] + 10n // index 0 -> 10, 1 -> 11
                case 'getTicket': return { tokenId: req.args[0] }
                default: throw new Error('unexpected ' + req.functionName)
            }
        })
        const { result } = renderHookWithProviders(() => useGreatLottoNft(), { chainId: 31337 })
        const out = await result.current.listTicketsByOwner('0xowner')
        expect(out.map((t) => t.tokenId)).toEqual([10n, 11n])
    })
})
