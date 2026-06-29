import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'

// Capture the args the scratchcard wrapper forwards to the shared hook.
const sharedSpy = vi.fn(() => ({ fee: 1n, withBuffer: 2n, error: null, loading: false, updatedAt: 1, refresh: () => {} }))
vi.mock('@/launch/hooks/useEntropyFee', () => ({ default: (...a) => sharedSpy(...a) }))
vi.mock('@/launch/hooks/address', () => ({
    default: () => ({ ScratchCardContractAddress: '0xSCRATCH' }),
}))

import useScratchEntropyFee from '../useEntropyFee'

beforeEach(() => sharedSpy.mockClear())

describe('scratchcard useEntropyFee (binding over shared hook)', () => {
    it('injects ScratchCard address + ABI + feeFn=getEntropyFee', () => {
        renderHook(() => useScratchEntropyFee())
        const arg = sharedSpy.mock.calls[0][0]
        expect(arg.contractAddress).toBe('0xSCRATCH')
        expect(arg.feeFn).toBe('getEntropyFee')
        expect(arg.abi).toBeDefined()
    })

    it('forwards caller opts (e.g. enabled/refreshMs) and they override defaults order', () => {
        renderHook(() => useScratchEntropyFee({ enabled: false, refreshMs: 0 }))
        const arg = sharedSpy.mock.calls[0][0]
        expect(arg.enabled).toBe(false)
        expect(arg.refreshMs).toBe(0)
        // injected contractAddress still present
        expect(arg.contractAddress).toBe('0xSCRATCH')
    })

    it('returns the shared hook result shape unchanged', () => {
        const { result } = renderHook(() => useScratchEntropyFee())
        expect(result.current).toEqual(expect.objectContaining({ fee: 1n, withBuffer: 2n }))
    })
})
