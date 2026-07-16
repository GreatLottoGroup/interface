import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'

// --- mock all wagmi/actions used by useWrite ---
const simulateContract = vi.fn()
const writeContract = vi.fn()
const signTypedData = vi.fn()
const waitForTransactionReceipt = vi.fn()
const getTransactionReceipt = vi.fn()
const getBlock = vi.fn()
const estimateMaxPriorityFeePerGas = vi.fn()
vi.mock('wagmi/actions', () => ({
    simulateContract: (...a) => simulateContract(...a),
    writeContract: (...a) => writeContract(...a),
    signTypedData: (...a) => signTypedData(...a),
    waitForTransactionReceipt: (...a) => waitForTransactionReceipt(...a),
    getTransactionReceipt: (...a) => getTransactionReceipt(...a),
    getBlock: (...a) => getBlock(...a),
    estimateMaxPriorityFeePerGas: (...a) => estimateMaxPriorityFeePerGas(...a),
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
    getBlock.mockReset()
    estimateMaxPriorityFeePerGas.mockReset()
    // Default EIP-1559 fee reads so the happy-path tests exercise the real fee-injection
    // branch. baseFee taken from the arbitrumSepolia error that motivated this (20066000).
    getBlock.mockResolvedValue({ baseFeePerGas: 20066000n })
    estimateMaxPriorityFeePerGas.mockResolvedValue(1000000n)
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

describe('useWrite.write — fee headroom injection', () => {
    // Regression: injected wallets estimate maxFeePerGas ≈ current baseFee with zero
    // headroom; on arbitrumSepolia the baseFee drifts up every block → sequencer rejects
    // with "max fee per gas less than block base fee". We inject baseFee×1.2 + priority.
    it('injects maxFeePerGas = baseFee×1.2 + priority into the write request', async () => {
        simulateContract.mockResolvedValue({ request: { chainId: 421614, ok: true }, result: true })
        writeContract.mockResolvedValue('0xtx')
        waitForTransactionReceipt.mockResolvedValue({ status: 'success' })

        const { result } = renderHook(() => useWrite(), { wrapper })
        await act(async () => { await result.current.write(REQ) })

        // 20066000 × 120 / 100 = 24079200; + 1000000 priority = 25079200
        expect(writeContract).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
            ok: true,
            maxFeePerGas: 25079200n,
            maxPriorityFeePerGas: 1000000n,
        }))
        // fee reads are scoped to the request's target chain
        expect(getBlock).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ chainId: 421614 }))
    })

    it('does not inject fees on a pre-EIP-1559 chain (baseFeePerGas null)', async () => {
        getBlock.mockResolvedValue({ baseFeePerGas: null })
        simulateContract.mockResolvedValue({ request: { ok: true }, result: true })
        writeContract.mockResolvedValue('0xtx')
        waitForTransactionReceipt.mockResolvedValue({ status: 'success' })

        const { result } = renderHook(() => useWrite(), { wrapper })
        await act(async () => { await result.current.write(REQ) })

        const arg = writeContract.mock.calls[0][1]
        expect(arg.maxFeePerGas).toBeUndefined()
        expect(arg.maxPriorityFeePerGas).toBeUndefined()
    })

    it('falls back to the wallet estimate when fee reads throw', async () => {
        getBlock.mockRejectedValue(new Error('rpc down'))
        simulateContract.mockResolvedValue({ request: { ok: true }, result: true })
        writeContract.mockResolvedValue('0xtx')
        waitForTransactionReceipt.mockResolvedValue({ status: 'success' })

        const { result } = renderHook(() => useWrite(), { wrapper })
        let out
        await act(async () => { out = await result.current.write(REQ) })

        // write still proceeds; no explicit fee fields handed to the wallet
        const arg = writeContract.mock.calls[0][1]
        expect(arg.maxFeePerGas).toBeUndefined()
        expect(out).toEqual(['0xtx', 'success'])
    })

    it('respects an explicit fee already set on the request', async () => {
        simulateContract.mockResolvedValue({ request: { ok: true, maxFeePerGas: 999n }, result: true })
        writeContract.mockResolvedValue('0xtx')
        waitForTransactionReceipt.mockResolvedValue({ status: 'success' })

        const { result } = renderHook(() => useWrite(), { wrapper })
        await act(async () => { await result.current.write(REQ) })

        // caller's explicit fee is preserved; we don't even read the block
        expect(getBlock).not.toHaveBeenCalled()
        expect(writeContract.mock.calls[0][1].maxFeePerGas).toBe(999n)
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
        // _errorHandle already toasted in the catch; the reverted branch must NOT add a 2nd error
        // toast on this fallback path → exactly one error toast (pending + error).
        expect(toastStatuses.filter((s) => s === 'error')).toHaveLength(1)
        expect(toastStatuses).toEqual(['pending', 'error'])
    })

    it('mined-but-reverted receipt → returns [tx, "reverted"] with an error toast (not silent)', async () => {
        // A normal reverted receipt does NOT throw, so _errorHandle never fires. Without the
        // explicit reverted branch this failure was silent (no success + no error). The tx hash
        // still exists, which is why payExecute must gate on the status, not the hash.
        simulateContract.mockResolvedValue({ request: { ok: true }, result: true })
        writeContract.mockResolvedValue('0xtx')
        waitForTransactionReceipt.mockResolvedValue({ status: 'reverted' })

        const { result } = renderHook(() => useWrite(), { wrapper })
        let out
        await act(async () => { out = await result.current.write(REQ) })

        expect(out).toEqual(['0xtx', 'reverted'])
        expect(result.current.status).toBe('reverted')
        const toastStatuses = setGlobalToast.mock.calls.map((c) => c[0].status)
        expect(toastStatuses).not.toContain('success')
        // pending, then an explicit error toast for the revert
        expect(toastStatuses).toEqual(['pending', 'error'])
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
