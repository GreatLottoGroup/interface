import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock the write hook so we can spy on the assembled contract call.
const writeSpy = vi.fn(async () => ['0xtxhash', 'success'])
vi.mock('@/launch/hooks/write', () => ({
    default: () => ({ write: writeSpy, error: null, isLoading: false, isSuccess: false, isPending: false, isConfirm: false }),
}))
// Mock the permit hook (exercised on the WithSign paths).
const getSignMessage = vi.fn(async () => ({ v: 27, r: '0xr', s: '0xs' }))
vi.mock('@/launch/hooks/permit', () => ({
    default: () => ({ getSignMessage, error: null, isLoading: false, isSuccess: false }),
}))
// Mock wagmi/actions readContract — getEntropyFee returns a fixed fee.
const readContractMock = vi.fn(async () => 1000n)
vi.mock('wagmi/actions', () => ({ readContract: (...a) => readContractMock(...a) }))

import { renderHookWithProviders } from '../../../../../../test/renderWithProviders'
import useGreatLotto from '../GreatLotto'

beforeEach(() => {
    writeSpy.mockClear(); readContractMock.mockClear(); getSignMessage.mockClear()
    getSignMessage.mockResolvedValue({ v: 27, r: '0xr', s: '0xs' })
    readContractMock.mockResolvedValue(1000n)
})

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

describe('useGreatLotto — reads & governance', () => {
    it.each([
        ['quoteTicket', (h) => h.quoteTicket([1, 2], 1), 'quoteTicket'],
        ['getEntropyFee', (h) => h.getEntropyFee(), 'getEntropyFee'],
        ['getDebt', (h) => h.getDebt(1n), 'getDebt'],
        ['getEntropyProvider', (h) => h.getEntropyProvider(), 'entropyProvider'],
        ['getCallbackGasLimit', (h) => h.getCallbackGasLimit(), 'callbackGasLimit'],
        ['getEntropyTimeout', (h) => h.getEntropyTimeout(), 'entropyTimeout'],
    ])('%s read', async (_n, call, fn) => {
        const { result } = renderHookWithProviders(() => useGreatLotto(), { chainId: 31337 })
        await call(result.current)
        expect(readContractMock.mock.calls[0][1].functionName).toBe(fn)
    })

    it('setEntropyProvider / setCallbackGasLimit / setEntropyTimeout write', async () => {
        const { result } = renderHookWithProviders(() => useGreatLotto(), { chainId: 31337 })
        await result.current.setEntropyProvider('0xp')
        expect(writeSpy.mock.calls[0][0].functionName).toBe('setEntropyProvider')
        await result.current.setCallbackGasLimit(2_000_000n)
        expect(writeSpy.mock.calls[1][0].functionName).toBe('setCallbackGasLimit')
        await result.current.setEntropyTimeout(3600n)
        expect(writeSpy.mock.calls[2][0].functionName).toBe('setEntropyTimeout')
    })
})

describe('useGreatLotto — WithSign paths + claimDebt', () => {
    const param = { numbers: [], multiple: 1, token: '0xtok', channelId: 0, deadline: 0n }

    it('issueTicketWithSign signs and submits v/r/s', async () => {
        const { result } = renderHookWithProviders(() => useGreatLotto(), { chainId: 31337 })
        await result.current.issueTicketWithSign(param, 100n)
        expect(getSignMessage).toHaveBeenCalled()
        const call = writeSpy.mock.calls[0][0]
        expect(call.functionName).toBe('issueTicketWithSign')
        expect(call.args.slice(1)).toEqual([27, '0xr', '0xs'])
    })

    it('issueTicketWithSign returns false on rejected signature', async () => {
        getSignMessage.mockResolvedValueOnce(undefined)
        const { result } = renderHookWithProviders(() => useGreatLotto(), { chainId: 31337 })
        expect(await result.current.issueTicketWithSign(param, 100n)).toBe(false)
        expect(writeSpy).not.toHaveBeenCalled()
    })

    it('issueTicketAndDrawWithSign appends userRandom after v/r/s and sends value', async () => {
        const { result } = renderHookWithProviders(() => useGreatLotto(), { chainId: 31337 })
        const out = await result.current.issueTicketAndDrawWithSign(param, 100n, { fee: 1000n })
        const call = writeSpy.mock.calls[0][0]
        expect(call.functionName).toBe('issueTicketAndDrawWithSign')
        expect(call.args[1]).toBe(27)
        expect(call.args[4]).toMatch(/^0x[0-9a-f]{64}$/) // userRandom last
        expect(call.value).toBe(1300n)
        expect(out[2].fee).toBe(1000n)
    })

    it('issueTicketAndDrawWithSign returns false on rejected signature', async () => {
        getSignMessage.mockResolvedValueOnce(false)
        const { result } = renderHookWithProviders(() => useGreatLotto(), { chainId: 31337 })
        expect(await result.current.issueTicketAndDrawWithSign(param, 1n, { fee: 1n })).toBe(false)
    })

    it('claimDebt(tokenId) writes claimDebt', async () => {
        const { result } = renderHookWithProviders(() => useGreatLotto(), { chainId: 31337 })
        await result.current.claimDebt(9n)
        expect(writeSpy.mock.calls[0][0].functionName).toBe('claimDebt')
        expect(writeSpy.mock.calls[0][0].args).toEqual([9n])
    })

    it('requestDraw passes a non-bigint fee through unchanged (feeWithBuffer defensive)', async () => {
        const { result } = renderHookWithProviders(() => useGreatLotto(), { chainId: 31337 })
        const [, , meta] = await result.current.requestDraw('1', { fee: 7 })
        expect(meta.value).toBe(7)
    })
})
