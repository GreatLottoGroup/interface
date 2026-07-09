import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

import {
    writeChannelAttribution,
    readChannelAttribution,
    clearChannelAttribution,
    CHANNEL_ATTRIBUTION_KEY as KEY,
    CHANNEL_ATTRIBUTION_TTL_MS as TTL_MS,
} from '../channelAttribution'

function makeStorage() {
    const store = new Map()
    return {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, v),
        removeItem: (k) => store.delete(k),
        _store: store,
    }
}

describe('writeChannelAttribution', () => {
    let s
    beforeEach(() => { s = makeStorage() })

    it('persists a positive integer id with a timestamp', () => {
        vi.spyOn(Date, 'now').mockReturnValue(1_000_000)
        writeChannelAttribution(1, s)
        expect(JSON.parse(s.getItem(KEY))).toEqual({ id: 1, ts: 1_000_000 })
    })

    it('accepts numeric strings and bigints, normalizing to Number', () => {
        writeChannelAttribution('7', s)
        expect(JSON.parse(s.getItem(KEY)).id).toBe(7)
        writeChannelAttribution(9n, s)
        expect(JSON.parse(s.getItem(KEY)).id).toBe(9)
    })

    it('is last-touch: overwrites an existing record and refreshes ts', () => {
        vi.spyOn(Date, 'now').mockReturnValue(100)
        writeChannelAttribution(1, s)
        vi.spyOn(Date, 'now').mockReturnValue(200)
        writeChannelAttribution(2, s)
        expect(JSON.parse(s.getItem(KEY))).toEqual({ id: 2, ts: 200 })
    })

    it('ignores non-positive / non-integer ids (never overwrites)', () => {
        writeChannelAttribution(1, s)
        writeChannelAttribution(0, s)
        writeChannelAttribution(-3, s)
        writeChannelAttribution(1.5, s)
        writeChannelAttribution('abc', s)
        writeChannelAttribution(null, s)
        expect(JSON.parse(s.getItem(KEY)).id).toBe(1)
    })

    it('is silent when storage throws (quota / disabled)', () => {
        const throwing = { setItem: () => { throw new Error('quota') }, getItem: () => null, removeItem: () => {} }
        expect(() => writeChannelAttribution(1, throwing)).not.toThrow()
    })

    it('no-ops without storage (SSR)', () => {
        expect(() => writeChannelAttribution(1, null)).not.toThrow()
    })
})

describe('readChannelAttribution', () => {
    let s
    beforeEach(() => { s = makeStorage() })
    afterEach(() => { vi.restoreAllMocks() })

    it('returns the id for a fresh record', () => {
        vi.spyOn(Date, 'now').mockReturnValue(1_000)
        writeChannelAttribution(5, s)
        expect(readChannelAttribution(s)).toBe(5)
    })

    it('returns null when nothing stored', () => {
        expect(readChannelAttribution(s)).toBeNull()
    })

    it('clears and returns null when older than the 30-day TTL', () => {
        vi.spyOn(Date, 'now').mockReturnValue(1_000)
        writeChannelAttribution(5, s)
        vi.spyOn(Date, 'now').mockReturnValue(1_000 + TTL_MS + 1)
        expect(readChannelAttribution(s)).toBeNull()
        expect(s.getItem(KEY)).toBeNull() // cleared as a side effect
    })

    it('keeps a record exactly at the TTL boundary', () => {
        vi.spyOn(Date, 'now').mockReturnValue(1_000)
        writeChannelAttribution(5, s)
        vi.spyOn(Date, 'now').mockReturnValue(1_000 + TTL_MS)
        expect(readChannelAttribution(s)).toBe(5)
    })

    it('returns null for malformed / missing fields', () => {
        s.setItem(KEY, 'not json')
        expect(readChannelAttribution(s)).toBeNull()
        s.setItem(KEY, JSON.stringify({ id: 0, ts: 1 }))
        expect(readChannelAttribution(s)).toBeNull()
        s.setItem(KEY, JSON.stringify({ id: 3 })) // no ts
        expect(readChannelAttribution(s)).toBeNull()
    })

    it('returns null (does not throw) without storage', () => {
        expect(readChannelAttribution(null)).toBeNull()
    })
})

describe('clearChannelAttribution', () => {
    it('removes the record', () => {
        const s = makeStorage()
        writeChannelAttribution(1, s)
        clearChannelAttribution(s)
        expect(s.getItem(KEY)).toBeNull()
    })
    it('no-ops without storage', () => {
        expect(() => clearChannelAttribution(null)).not.toThrow()
    })
})
