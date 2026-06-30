import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'

const readContract = vi.fn()
vi.mock('wagmi/actions', () => ({ readContract: (...a) => readContract(...a) }))
// Stable config object — a fresh {} each render would change useCallback(refresh)'s
// identity every render and spin the auto-refresh effect into an infinite loop.
const CONFIG = {}
vi.mock('wagmi', () => ({ useConfig: () => CONFIG, useChainId: () => 31337 }))
// React Query stub (cache-contract-reads-react-query). The client MUST be stable across
// renders — queryClient is in refresh()'s useCallback deps, so a fresh object each render
// would re-spin the 10s auto-refresh effect into a loop (same reason CONFIG is hoisted).
// fetchQuery passes through to queryFn so readContract is still exercised by every poll.
const QUERY_CLIENT = { fetchQuery: (opts) => opts.queryFn(), invalidateQueries: () => {} }
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => QUERY_CLIENT }))

import useEntropyFee from '../useEntropyFee'

const ABI = [{ type: 'function', name: 'entropyFee' }]
const ADDR = '0xfee0000000000000000000000000000000000fee'

beforeEach(() => { readContract.mockReset() })
afterEach(() => { vi.useRealTimers() })

describe('useEntropyFee', () => {
    it('reads the fee and exposes withBuffer = fee × 1.2 (integer math)', async () => {
        readContract.mockResolvedValue(1000n)
        const { result } = renderHook(() => useEntropyFee({ contractAddress: ADDR, abi: ABI, refreshMs: 0 }))
        await waitFor(() => expect(result.current.fee).toBe(1000n))
        expect(result.current.withBuffer).toBe(1200n)
        expect(result.current.error).toBeNull()
        expect(readContract.mock.calls[0][1].functionName).toBe('entropyFee')
    })

    it('coerces a non-bigint fee via BigInt()', async () => {
        readContract.mockResolvedValue('500')
        const { result } = renderHook(() => useEntropyFee({ contractAddress: ADDR, abi: ABI, refreshMs: 0 }))
        await waitFor(() => expect(result.current.fee).toBe(500n))
        expect(result.current.withBuffer).toBe(600n)
    })

    it('is inactive (no read, null fee) when contractAddress/abi missing', async () => {
        const { result } = renderHook(() => useEntropyFee({ refreshMs: 0 }))
        // give the effect a tick
        await act(async () => {})
        expect(readContract).not.toHaveBeenCalled()
        expect(result.current.fee).toBeNull()
        expect(result.current.withBuffer).toBeNull()
        // manual refresh on an inactive hook returns null
        let r
        await act(async () => { r = await result.current.refresh() })
        expect(r).toBeNull()
    })

    it('is inactive when enabled:false', async () => {
        const { result } = renderHook(() => useEntropyFee({ contractAddress: ADDR, abi: ABI, enabled: false, refreshMs: 0 }))
        await act(async () => {})
        expect(readContract).not.toHaveBeenCalled()
        expect(result.current.fee).toBeNull()
    })

    it('captures a read error into error state, leaves fee null', async () => {
        readContract.mockRejectedValue({ shortMessage: 'provider down' })
        const { result } = renderHook(() => useEntropyFee({ contractAddress: ADDR, abi: ABI, refreshMs: 0 }))
        await waitFor(() => expect(result.current.loading).toBe(false))
        expect(result.current.error).toBe('provider down')
        expect(result.current.fee).toBeNull()
    })

    it('falls back to a generic error message when no shortMessage/message', async () => {
        readContract.mockRejectedValue({})
        const { result } = renderHook(() => useEntropyFee({ contractAddress: ADDR, abi: ABI, refreshMs: 0 }))
        await waitFor(() => expect(result.current.loading).toBe(false))
        expect(result.current.error).toBe('Failed to load entropy fee')
    })

    it('honors a custom feeFn (e.g. getEntropyFee)', async () => {
        readContract.mockResolvedValue(7n)
        const { result } = renderHook(() => useEntropyFee({ contractAddress: ADDR, abi: ABI, feeFn: 'getEntropyFee', refreshMs: 0 }))
        await waitFor(() => expect(result.current.fee).toBe(7n))
        expect(readContract.mock.calls[0][1].functionName).toBe('getEntropyFee')
    })
})
