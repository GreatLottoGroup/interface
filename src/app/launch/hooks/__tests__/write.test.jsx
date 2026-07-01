import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'

// --- mock all wagmi/actions used by useWrite ---
const simulateContract = vi.fn()
const writeContract = vi.fn()
const signTypedData = vi.fn()
const waitForTransactionReceipt = vi.fn()
const getTransactionReceipt = vi.fn()
vi.mock('wagmi/actions', () => ({
    simulateContract: (...a) => simulateContract(...a),
    writeContract: (...a) => writeContract(...a),
    signTypedData: (...a) => signTypedData(...a),
    waitForTransactionReceipt: (...a) => waitForTransactionReceipt(...a),
    getTransactionReceipt: (...a) => getTransactionReceipt(...a),
}))
// useConfig only needs to return *something*; we never touch its internals here.
vi.mock('wagmi', () => ({ useConfig: () => ({}) }))
// RainbowKit recent-tx registration is a wallet-UI side effect orthogonal to useWrite's
// logic under test; stub the hook so we don't need a RainbowKitProvider in the wrapper.
vi.mock('@rainbow-me/rainbowkit', () => ({ useAddRecentTransaction: () => vi.fn() }))
// Keep the real viem (errorHandle needs BaseError et al.); only stub parseSignature.
vi.mock('viem', async (importOriginal) => ({
    ...(await importOriginal()),
    parseSignature: (sig) => ({ parsed: sig }),
}))

import useWrite from '../write'
import { SetTransactionContext } from '../transactionsContext'
import { SetGlobalToastContext } from '../globalToastContext'

let setTransaction, setGlobalToast
function wrapper({ children }) {
    return (
        <SetGlobalToastContext.Provider value={setGlobalToast}>
            <SetTransactionContext.Provider value={setTransaction}>
                {children}
            </SetTransactionContext.Provider>
        </SetGlobalToastContext.Provider>
    )
}

beforeEach(() => {
    simulateContract.mockReset()
    writeContract.mockReset()
    signTypedData.mockReset()
    waitForTransactionReceipt.mockReset()
    getTransactionReceipt.mockReset()
    setTransaction = vi.fn()
    setGlobalToast = vi.fn()
})

const REQ = { functionName: 'approve', args: [] }

describe('useWrite.write — happy path (loading→pending→confirm→success)', () => {
    it('simulates, writes, waits, and returns [tx, "success"]', async () => {
        simulateContract.mockResolvedValue({ request: { ok: true }, result: true })
        writeContract.mockResolvedValue('0xtx')
        waitForTransactionReceipt.mockResolvedValue({ status: 'success' })

        const { result } = renderHook(() => useWrite(), { wrapper })

        let out
        await act(async () => { out = await result.current.write(REQ) })

        expect(out).toEqual(['0xtx', 'success'])
        expect(result.current.isConfirm).toBe(true)
        expect(result.current.isPending).toBe(false)
        expect(result.current.isLoading).toBe(false)
        expect(result.current.status).toBe('success')
        // persisted as pending then success
        expect(setTransaction).toHaveBeenCalledTimes(2)
        // toast pending then success
        const toastStatuses = setGlobalToast.mock.calls.map((c) => c[0].status)
        expect(toastStatuses).toEqual(['pending', 'success'])
    })

    it('still writes when the contract fn is void (simulate result undefined)', async () => {
        // Regression: void writes (withdraw / claimPayout / setSellBenefitRate / registerChannel)
        // simulate to { request, result: undefined } — gating on `result` silently skipped them.
        simulateContract.mockResolvedValue({ request: { ok: true }, result: undefined })
        writeContract.mockResolvedValue('0xtx')
        waitForTransactionReceipt.mockResolvedValue({ status: 'success' })

        const { result } = renderHook(() => useWrite(), { wrapper })
        let out
        await act(async () => { out = await result.current.write(REQ) })

        expect(writeContract).toHaveBeenCalled()
        expect(out).toEqual(['0xtx', 'success'])
    })
})

describe('useWrite.write — failure paths', () => {
    it('simulate failure → error state, no write, returns [undefined, undefined]', async () => {
        simulateContract.mockRejectedValue(new Error('sim revert'))

        const { result } = renderHook(() => useWrite(), { wrapper })
        let out
        await act(async () => { out = await result.current.write(REQ) })

        expect(out).toEqual([undefined, undefined])
        expect(writeContract).not.toHaveBeenCalled()
        expect(result.current.status).toBe('error')
        expect(result.current.error).toBeDefined()
        expect(setGlobalToast).toHaveBeenCalledWith(expect.objectContaining({ status: 'error' }))
    })

    it('writeContract failure → error toast, tx undefined', async () => {
        simulateContract.mockResolvedValue({ request: { ok: true }, result: true })
        writeContract.mockRejectedValue(new Error('user rejected'))

        const { result } = renderHook(() => useWrite(), { wrapper })
        let out
        await act(async () => { out = await result.current.write(REQ) })

        expect(out[0]).toBeUndefined()
        expect(waitForTransactionReceipt).not.toHaveBeenCalled()
        expect(result.current.status).toBe('error')
    })

    it('waitForReceipt failure falls back to getTransactionReceipt', async () => {
        simulateContract.mockResolvedValue({ request: { ok: true }, result: true })
        writeContract.mockResolvedValue('0xtx')
        waitForTransactionReceipt.mockRejectedValue(new Error('timeout'))
        getTransactionReceipt.mockResolvedValue({ status: 'reverted' })

        const { result } = renderHook(() => useWrite(), { wrapper })
        let out
        await act(async () => { out = await result.current.write(REQ) })

        expect(getTransactionReceipt).toHaveBeenCalled()
        expect(out).toEqual(['0xtx', 'reverted'])
        // reverted ≠ success → no success toast
        const toastStatuses = setGlobalToast.mock.calls.map((c) => c[0].status)
        expect(toastStatuses).not.toContain('success')
    })
})

describe('useWrite.sign', () => {
    it('returns parsed signature + sets isSuccess on success', async () => {
        signTypedData.mockResolvedValue('0xsig')
        const { result } = renderHook(() => useWrite(), { wrapper })
        let s
        await act(async () => { s = await result.current.sign({ foo: 'bar' }) })
        expect(s).toEqual({ parsed: '0xsig' })
        expect(result.current.isSuccess).toBe(true)
        expect(result.current.isLoading).toBe(false)
    })

    it('sign failure → error handled, returns undefined, isSuccess stays false', async () => {
        signTypedData.mockRejectedValue(new Error('rejected'))
        const { result } = renderHook(() => useWrite(), { wrapper })
        let s
        await act(async () => { s = await result.current.sign({ foo: 'bar' }) })
        expect(s).toBeUndefined()
        expect(result.current.isSuccess).toBe(false)
        expect(setGlobalToast).toHaveBeenCalledWith(expect.objectContaining({ status: 'error' }))
    })
})

describe('useWrite.simulate', () => {
    it('returns [result, request] on success', async () => {
        simulateContract.mockResolvedValue({ request: { r: 1 }, result: 99n })
        const { result } = renderHook(() => useWrite(), { wrapper })
        let out
        await act(async () => { out = await result.current.simulate(REQ) })
        expect(out).toEqual([99n, { r: 1 }])
    })

    it('returns [undefined, undefined] + error on failure', async () => {
        simulateContract.mockRejectedValue(new Error('boom'))
        const { result } = renderHook(() => useWrite(), { wrapper })
        let out
        await act(async () => { out = await result.current.simulate(REQ) })
        expect(out).toEqual([undefined, undefined])
        expect(result.current.error).toBeDefined()
    })
})
