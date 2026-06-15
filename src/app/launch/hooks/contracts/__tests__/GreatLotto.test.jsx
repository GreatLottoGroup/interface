import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock the write hook so we can spy on the assembled contract call.
const writeSpy = vi.fn(async () => ['0xtxhash', 'success'])
vi.mock('@/launch/hooks/write', () => ({
    default: () => ({ write: writeSpy, error: null, isLoading: false, isSuccess: false, isPending: false, isConfirm: false }),
}))
// Mock the permit hook (not exercised on the no-sign paths).
vi.mock('@/launch/hooks/permit', () => ({
    default: () => ({ getSignMessage: vi.fn(async () => ({ v: 27, r: '0x', s: '0x' })), error: null, isLoading: false, isSuccess: false }),
}))
// Mock wagmi/actions readContract — getEntropyFee returns a fixed fee.
const readContractMock = vi.fn(async () => 1000n)
vi.mock('wagmi/actions', () => ({ readContract: (...a) => readContractMock(...a) }))

import { renderHookWithProviders } from '../../../../../../test/renderWithProviders'
import useGreatLotto from '../GreatLotto'

beforeEach(() => { writeSpy.mockClear(); readContractMock.mockClear() })

describe('useGreatLotto — instant-draw call assembly', () => {
    it('requestDraw passes a non-zero userRandom and a buffered entropy fee value', async () => {
        const { result } = renderHookWithProviders(() => useGreatLotto(), { chainId: 31337 })
        await result.current.requestDraw('5')

        expect(writeSpy).toHaveBeenCalledTimes(1)
        const call = writeSpy.mock.calls[0][0]
        expect(call.functionName).toBe('requestDraw')
        expect(call.args[0]).toBe('5')
        // userRandom: 0x + 64 hex, non-zero
        expect(call.args[1]).toMatch(/^0x[0-9a-f]{64}$/)
        expect(BigInt(call.args[1])).not.toBe(0n)
        // value = fee × 1.3 (1000 + 300)
        expect(call.value).toBe(1300n)
    })

    it('issueTicketAndDraw appends userRandom to the IssueParam and sends fee as value', async () => {
        const { result } = renderHookWithProviders(() => useGreatLotto(), { chainId: 31337 })
        const issueParam = { numbers: [], multiple: 2, token: '0xtoken', channelId: 0, deadline: 0n }
        await result.current.issueTicketAndDraw(issueParam, { fee: 1000n })

        const call = writeSpy.mock.calls[0][0]
        expect(call.functionName).toBe('issueTicketAndDraw')
        // args: [param, userRandom]
        expect(call.args[0].multiple).toBe(2)
        expect(call.args[1]).toMatch(/^0x[0-9a-f]{64}$/)
        expect(call.value).toBe(1300n)
    })

    it('issueTicket (buy only) sends no value and no userRandom', async () => {
        const { result } = renderHookWithProviders(() => useGreatLotto(), { chainId: 31337 })
        await result.current.issueTicket({ numbers: [], multiple: 1, token: '0xtoken', channelId: 0, deadline: 1n })

        const call = writeSpy.mock.calls[0][0]
        expect(call.functionName).toBe('issueTicket')
        expect(call.value).toBeUndefined()
        expect(call.args.length).toBe(1)
    })
})
