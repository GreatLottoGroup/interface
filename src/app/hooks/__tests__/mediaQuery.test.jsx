import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useMediaQueryContext } from '../mediaQuery'

// jsdom has no matchMedia; install a controllable stub.
function installMatchMedia(matches) {
    const listeners = new Set()
    const mqls = new Map()
    window.matchMedia = vi.fn((query) => {
        const mql = {
            matches: matches(query),
            media: query,
            addEventListener: (_e, cb) => listeners.add(cb),
            removeEventListener: (_e, cb) => listeners.delete(cb),
        }
        mqls.set(query, mql)
        return mql
    })
    return {
        fire: (next) => {
            for (const [query, mql] of mqls) mql.matches = next(query)
            listeners.forEach((cb) => cb())
        },
    }
}

beforeEach(() => { vi.restoreAllMocks() })
afterEach(() => { delete window.matchMedia })

describe('useMediaQueryContext', () => {
    it('reports mobile when the mobile query matches', () => {
        installMatchMedia((q) => q.includes('max-width: 767px'))
        const { result } = renderHook(() => useMediaQueryContext())
        expect(result.current.isMobile).toBe(true)
        expect(result.current.isDesktop).toBe(false)
    })

    it('reports desktop when the wide queries match', () => {
        installMatchMedia((q) => q.includes('min-width'))
        const { result } = renderHook(() => useMediaQueryContext())
        expect(result.current.isMobile).toBe(false)
        expect(result.current.isTablet).toBe(true)
        expect(result.current.isDesktop).toBe(true)
    })

    it('updates on a matchMedia change event', () => {
        const ctl = installMatchMedia(() => false)
        const { result } = renderHook(() => useMediaQueryContext())
        expect(result.current.isMobile).toBe(false)
        act(() => { ctl.fire((q) => q.includes('max-width: 767px')) })
        expect(result.current.isMobile).toBe(true)
    })

    it('falls back to false when window.matchMedia is unavailable (SSR-safe)', () => {
        delete window.matchMedia
        const { result } = renderHook(() => useMediaQueryContext())
        expect(result.current).toEqual({ isMobile: false, isTablet: false, isDesktop: false })
    })
})
