import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'

import usePersistedBool from '../usePersistedBool'

const KEY = 'test-pref'

describe('usePersistedBool', () => {
    beforeEach(() => {
        localStorage.clear()
    })

    it('falls back to the default when nothing is persisted', () => {
        const { result } = renderHook(() => usePersistedBool(KEY, true))
        expect(result.current[0]).toBe(true)

        const { result: r2 } = renderHook(() => usePersistedBool(KEY, false))
        expect(r2.current[0]).toBe(false)
    })

    it('reads the persisted value on mount, overriding the default', () => {
        localStorage.setItem(KEY, 'false')
        const { result } = renderHook(() => usePersistedBool(KEY, true))
        // mount effect swaps the SSR-safe default for the stored value.
        expect(result.current[0]).toBe(false)
    })

    it('set() updates state AND writes back to localStorage', () => {
        const { result } = renderHook(() => usePersistedBool(KEY, true))
        act(() => { result.current[1](false) })
        expect(result.current[0]).toBe(false)
        expect(localStorage.getItem(KEY)).toBe('false')

        act(() => { result.current[1](true) })
        expect(result.current[0]).toBe(true)
        expect(localStorage.getItem(KEY)).toBe('true')
    })

    it('coerces truthy / falsy set() arguments to a boolean', () => {
        const { result } = renderHook(() => usePersistedBool(KEY, true))
        act(() => { result.current[1](0) })
        expect(result.current[0]).toBe(false)
        expect(localStorage.getItem(KEY)).toBe('false')
    })
})
