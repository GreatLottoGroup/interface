import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'

const waitForTransactionReceipt = vi.fn()
const getTransactionReceipt = vi.fn()
vi.mock('wagmi/actions', () => ({
    waitForTransactionReceipt: (...a) => waitForTransactionReceipt(...a),
    getTransactionReceipt: (...a) => getTransactionReceipt(...a),
}))
const CONFIG = { state: { chainId: 31337 } }
vi.mock('wagmi', () => ({
    useConfig: () => CONFIG,
    useAccount: () => ({ address: '0xacct' }),
}))

import { useTransactions } from '../transactions'

const KEY = ['global-transactions', 31337, '0xacct'].join('-')

beforeEach(() => {
    localStorage.clear()
    waitForTransactionReceipt.mockReset()
    getTransactionReceipt.mockReset()
})

describe('useTransactions', () => {
    it('mounts empty when no localStorage entry', async () => {
        const { result } = renderHook(() => useTransactions())
        await waitFor(() => expect(result.current.transactions).toEqual([]))
    })

    it('setTransaction adds a new tx and persists to localStorage', async () => {
        const { result } = renderHook(() => useTransactions())
        await act(async () => { result.current.setTransaction({ hash: '0x1', status: 'pending' }) })
        expect(result.current.transactions).toHaveLength(1)
        const persisted = JSON.parse(localStorage.getItem(KEY))
        expect(persisted[0].hash).toBe('0x1')
    })

    it('setTransaction updates an existing tx in place (by hash)', async () => {
        const { result } = renderHook(() => useTransactions())
        await act(async () => { result.current.setTransaction({ hash: '0x1', status: 'pending' }) })
        await act(async () => { result.current.setTransaction({ hash: '0x1', status: 'success' }) })
        expect(result.current.transactions).toHaveLength(1)
        expect(result.current.transactions[0].status).toBe('success')
    })

    it('ignores a tx without a hash', async () => {
        const { result } = renderHook(() => useTransactions())
        await act(async () => { result.current.setTransaction({ status: 'pending' }) })
        expect(result.current.transactions).toHaveLength(0)
    })

    it('caps the list at 10 (ring buffer drops the oldest)', async () => {
        const { result } = renderHook(() => useTransactions())
        await act(async () => {
            for (let i = 0; i < 12; i++) result.current.setTransaction({ hash: '0x' + i, status: 'pending' }, undefined, true)
        })
        const persisted = JSON.parse(localStorage.getItem(KEY))
        expect(persisted).toHaveLength(10)
        // oldest (0x0, 0x1) dropped; newest kept
        expect(persisted.map((t) => t.hash)).not.toContain('0x0')
        expect(persisted.map((t) => t.hash)).toContain('0x11')
    })

    it('getTransaction finds by hash; returns undefined for unknown/empty', async () => {
        const { result } = renderHook(() => useTransactions())
        await act(async () => { result.current.setTransaction({ hash: '0xabc', status: 'pending' }) })
        expect(result.current.getTransaction('0xabc').status).toBe('pending')
        expect(result.current.getTransaction('0xZZ')).toBeUndefined()
        expect(result.current.getTransaction()).toBeUndefined()
    })

    it('hasPendingTrans returns index of first pending, -1 when none', async () => {
        const { result } = renderHook(() => useTransactions())
        expect(result.current.hasPendingTrans([{ status: 'success' }, { status: 'pending' }])).toBe(1)
        expect(result.current.hasPendingTrans([{ status: 'success' }])).toBe(-1)
    })

    it('delTransaction clears the list', async () => {
        const { result } = renderHook(() => useTransactions())
        await act(async () => { result.current.setTransaction({ hash: '0x1', status: 'pending' }) })
        await act(async () => { result.current.delTransaction() })
        expect(result.current.transactions).toEqual([])
    })

    it('checkTransactions resolves a pending tx to its receipt status', async () => {
        waitForTransactionReceipt.mockResolvedValue({ status: 'success' })
        const { result } = renderHook(() => useTransactions())
        await act(async () => {
            await result.current.checkTransactions([{ hash: '0x1', status: 'pending' }])
        })
        expect(waitForTransactionReceipt).toHaveBeenCalled()
        // the resolved status got written through setTransaction
        const persisted = JSON.parse(localStorage.getItem(KEY))
        expect(persisted.find((t) => t.hash === '0x1').status).toBe('success')
    })

    it('checkTransactions falls back to getTransactionReceipt when waitFor throws', async () => {
        waitForTransactionReceipt.mockRejectedValue(new Error('timeout'))
        getTransactionReceipt.mockResolvedValue({ status: 'reverted' })
        const { result } = renderHook(() => useTransactions())
        await act(async () => {
            await result.current.checkTransactions([{ hash: '0x9', status: 'pending' }])
        })
        expect(getTransactionReceipt).toHaveBeenCalled()
        const persisted = JSON.parse(localStorage.getItem(KEY))
        expect(persisted.find((t) => t.hash === '0x9').status).toBe('reverted')
    })
})
