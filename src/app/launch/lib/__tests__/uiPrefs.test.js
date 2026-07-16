import { describe, it, expect, beforeEach } from 'vitest'

import {
    readBoolPref,
    writeBoolPref,
    USE_PERMIT_KEY,
    SCRATCHCARD_DRAW_KEY,
    LOTTERY_DRAW_KEY,
} from '../uiPrefs'

function makeStorage() {
    const store = new Map()
    return {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, v),
        removeItem: (k) => store.delete(k),
        _store: store,
    }
}

describe('writeBoolPref', () => {
    let s
    beforeEach(() => { s = makeStorage() })

    it('persists booleans as the strings "true" / "false"', () => {
        writeBoolPref('k', true, s)
        expect(s.getItem('k')).toBe('true')
        writeBoolPref('k', false, s)
        expect(s.getItem('k')).toBe('false')
    })

    it('coerces truthy / falsy values to a boolean string', () => {
        writeBoolPref('k', 1, s)
        expect(s.getItem('k')).toBe('true')
        writeBoolPref('k', 0, s)
        expect(s.getItem('k')).toBe('false')
    })

    it('is a no-op (no throw) when storage is unavailable', () => {
        expect(() => writeBoolPref('k', true, null)).not.toThrow()
    })

    it('swallows a throwing setItem (quota / disabled)', () => {
        const throwing = { getItem: () => null, setItem: () => { throw new Error('quota') } }
        expect(() => writeBoolPref('k', true, throwing)).not.toThrow()
    })
})

describe('readBoolPref', () => {
    let s
    beforeEach(() => { s = makeStorage() })

    it('round-trips a written value', () => {
        writeBoolPref('k', false, s)
        expect(readBoolPref('k', true, s)).toBe(false)
        writeBoolPref('k', true, s)
        expect(readBoolPref('k', false, s)).toBe(true)
    })

    it('returns the fallback when the key is unset', () => {
        expect(readBoolPref('missing', true, s)).toBe(true)
        expect(readBoolPref('missing', false, s)).toBe(false)
    })

    it('returns the fallback on a malformed value', () => {
        s.setItem('k', 'yes')
        expect(readBoolPref('k', true, s)).toBe(true)
        expect(readBoolPref('k', false, s)).toBe(false)
    })

    it('returns the fallback when storage is unavailable', () => {
        expect(readBoolPref('k', true, null)).toBe(true)
        expect(readBoolPref('k', false, null)).toBe(false)
    })

    it('returns the fallback when getItem throws', () => {
        const throwing = { getItem: () => { throw new Error('nope') } }
        expect(readBoolPref('k', true, throwing)).toBe(true)
    })
})

describe('preference keys', () => {
    it('permit is shared (single key); draw keys are distinct per product', () => {
        expect(USE_PERMIT_KEY).toBe('global-use-permit')
        expect(SCRATCHCARD_DRAW_KEY).not.toBe(LOTTERY_DRAW_KEY)
    })
})
