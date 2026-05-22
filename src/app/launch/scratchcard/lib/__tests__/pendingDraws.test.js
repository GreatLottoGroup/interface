import { describe, it, expect, beforeEach } from 'vitest'

import {
    buildKey,
    readPendingDraws,
    addPendingDraw,
    removePendingDraw,
    clearPendingDraws,
    classifyDrawState,
} from '../pendingDraws'

function makeStorage() {
    const store = new Map()
    return {
        getItem: (k) => store.has(k) ? store.get(k) : null,
        setItem: (k, v) => store.set(k, v),
        removeItem: (k) => store.delete(k),
        _store: store,
    }
}

const ADDR = '0xAbCdEf0000000000000000000000000000000123'

describe('buildKey', () => {
    it('lowercases the address and prefixes correctly', () => {
        expect(buildKey(31337, ADDR)).toBe('scratchcard:pending:31337:' + ADDR.toLowerCase())
    })
    it('returns null when chainId or address is missing', () => {
        expect(buildKey(undefined, ADDR)).toBeNull()
        expect(buildKey(31337, undefined)).toBeNull()
    })
})

describe('readPendingDraws', () => {
    let s
    beforeEach(() => { s = makeStorage() })

    it('returns [] when nothing stored', () => {
        expect(readPendingDraws(31337, ADDR, s)).toEqual([])
    })

    it('parses valid stored entries', () => {
        s.setItem(buildKey(31337, ADDR), JSON.stringify([{ seq: '1', tokenId: '7', quantity: 3 }]))
        const arr = readPendingDraws(31337, ADDR, s)
        expect(arr).toHaveLength(1)
        expect(arr[0].seq).toBe('1')
    })

    it('drops malformed entries (missing seq or tokenId)', () => {
        s.setItem(buildKey(31337, ADDR), JSON.stringify([{ seq: '1' }, { tokenId: '5' }, { seq: '2', tokenId: '8' }]))
        const arr = readPendingDraws(31337, ADDR, s)
        expect(arr).toHaveLength(1)
        expect(arr[0].seq).toBe('2')
    })

    it('returns [] when stored value is corrupt JSON', () => {
        s.setItem(buildKey(31337, ADDR), '{not json')
        expect(readPendingDraws(31337, ADDR, s)).toEqual([])
    })
})

describe('addPendingDraw', () => {
    let s
    beforeEach(() => { s = makeStorage() })

    it('inserts a new entry and persists it', () => {
        const out = addPendingDraw(31337, ADDR, { seq: '5', tokenId: '7', quantity: 2 }, s)
        expect(out).toHaveLength(1)
        expect(readPendingDraws(31337, ADDR, s)[0].seq).toBe('5')
    })

    it('upserts: replacing the existing entry with same seq, no duplication', () => {
        addPendingDraw(31337, ADDR, { seq: '5', tokenId: '7', quantity: 2 }, s)
        const out = addPendingDraw(31337, ADDR, { seq: '5', tokenId: '7', quantity: 4 }, s)
        expect(out).toHaveLength(1)
        expect(out[0].quantity).toBe(4)
    })

    it('keeps newest at the front', () => {
        addPendingDraw(31337, ADDR, { seq: '1', tokenId: '7' }, s)
        addPendingDraw(31337, ADDR, { seq: '2', tokenId: '8' }, s)
        const arr = readPendingDraws(31337, ADDR, s)
        expect(arr.map(e => e.seq)).toEqual(['2', '1'])
    })
})

describe('removePendingDraw', () => {
    let s
    beforeEach(() => {
        s = makeStorage()
        addPendingDraw(31337, ADDR, { seq: '1', tokenId: '7' }, s)
        addPendingDraw(31337, ADDR, { seq: '2', tokenId: '8' }, s)
    })

    it('removes by seq string', () => {
        const out = removePendingDraw(31337, ADDR, '1', s)
        expect(out.map(e => e.seq)).toEqual(['2'])
    })

    it('coerces non-string seq', () => {
        const out = removePendingDraw(31337, ADDR, 2, s)
        expect(out.map(e => e.seq)).toEqual(['1'])
    })

    it('is a no-op when seq does not exist', () => {
        const out = removePendingDraw(31337, ADDR, '99', s)
        expect(out).toHaveLength(2)
    })
})

describe('clearPendingDraws', () => {
    it('removes the entire bucket', () => {
        const s = makeStorage()
        addPendingDraw(31337, ADDR, { seq: '1', tokenId: '7' }, s)
        clearPendingDraws(31337, ADDR, s)
        expect(readPendingDraws(31337, ADDR, s)).toEqual([])
    })
})

describe('classifyDrawState', () => {
    it('returns resolved when on-chain entry is gone', () => {
        expect(classifyDrawState({ exists: false }, 3600)).toBe('resolved')
    })
    it('returns pending while still inside the timeout window', () => {
        const now = 1000
        expect(classifyDrawState({ exists: true, requestedAt: 900 }, 200, now)).toBe('pending')
    })
    it('returns timed-out when now > requestedAt + timeout', () => {
        const now = 5000
        expect(classifyDrawState({ exists: true, requestedAt: 100 }, 60, now)).toBe('timed-out')
    })
    it('handles bigint requestedAt (as returned from contracts)', () => {
        expect(classifyDrawState({ exists: true, requestedAt: 100n }, 60, 200)).toBe('timed-out')
    })
    it('returns pending when timeout is zero (sentinel)', () => {
        // entropyTimeout=0 means "timeout disabled"; treat as not yet timed out
        expect(classifyDrawState({ exists: true, requestedAt: 100 }, 0, 9999)).toBe('pending')
    })
})

describe('account scoping', () => {
    const A = '0x0000000000000000000000000000000000000001'
    const B = '0x0000000000000000000000000000000000000002'
    it('keeps entries from different accounts independent', () => {
        const s = makeStorage()
        addPendingDraw(31337, A, { seq: '1', tokenId: '7' }, s)
        addPendingDraw(31337, B, { seq: '1', tokenId: '7' }, s)
        expect(readPendingDraws(31337, A, s)).toHaveLength(1)
        expect(readPendingDraws(31337, B, s)).toHaveLength(1)
        removePendingDraw(31337, A, '1', s)
        expect(readPendingDraws(31337, A, s)).toEqual([])
        expect(readPendingDraws(31337, B, s)).toHaveLength(1)
    })
    it('keeps entries from different chains independent', () => {
        const s = makeStorage()
        addPendingDraw(31337, A, { seq: '1', tokenId: '7' }, s)
        addPendingDraw(8453,  A, { seq: '1', tokenId: '7' }, s)
        expect(readPendingDraws(31337, A, s)).toHaveLength(1)
        expect(readPendingDraws(8453,  A, s)).toHaveLength(1)
    })
})
