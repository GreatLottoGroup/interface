import { describe, it, expect } from 'vitest'
import { renderHook } from '@testing-library/react'

import useStableApi from '../useStableApi'

// Simulate a contract hook: rebuilds `fresh` every render with BRAND-NEW function
// closures (exactly what the real hooks do), plus reactive status values from props.
function useFakeContract({ isLoading = false, tag = 'a' } = {}) {
    const fresh = {
        read: () => tag, // new closure each render, captures the latest `tag`
        write: () => 'w',
        isLoading, // reactive value
        error: undefined,
        addr: '0xABC', // static primitive
    }
    return useStableApi(fresh)
}

describe('useStableApi', () => {
    it('keeps object + function identity stable across renders when reactive values are unchanged', () => {
        // This is THE property that breaks the infinite-loop: a consumer keying an
        // effect on this object must NOT see a new identity every render.
        const { result, rerender } = renderHook((props) => useFakeContract(props), {
            initialProps: { tag: 'a' },
        })
        const firstObj = result.current
        const firstRead = result.current.read
        rerender({ tag: 'b' }) // new render, new closures, SAME reactive values
        expect(result.current).toBe(firstObj)
        expect(result.current.read).toBe(firstRead)
    })

    it('delegates to the latest closure (no stale reads)', () => {
        const { result, rerender } = renderHook((props) => useFakeContract(props), {
            initialProps: { tag: 'a' },
        })
        expect(result.current.read()).toBe('a')
        rerender({ tag: 'b' })
        expect(result.current.read()).toBe('b') // same stable fn, latest logic
    })

    it('re-exposes reactive values and changes identity only when they change', () => {
        const { result, rerender } = renderHook((props) => useFakeContract(props), {
            initialProps: { isLoading: false },
        })
        const before = result.current
        expect(result.current.isLoading).toBe(false)
        rerender({ isLoading: true })
        expect(result.current).not.toBe(before) // identity tracks status change
        expect(result.current.isLoading).toBe(true)
        expect(result.current.read).toBe(before.read) // functions stay stable
    })

    it('exposes both function and value properties', () => {
        const { result } = renderHook(() => useFakeContract())
        expect(typeof result.current.read).toBe('function')
        expect(typeof result.current.write).toBe('function')
        expect(result.current.addr).toBe('0xABC')
    })
})
