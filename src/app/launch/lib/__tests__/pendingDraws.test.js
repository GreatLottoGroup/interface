import { describe, it, expect, beforeEach } from 'vitest'

import {
    buildKey,
    readPending,
    addPending,
    forgetPending,
    clearPending,
    classifyRequest,
    coarseStatus,
} from '../pendingDraws'

function makeStorage() {
    const store = new Map()
    return {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, v),
        removeItem: (k) => store.delete(k),
        _store: store,
    }
}

const PREFIX = 'lottery:pending:'
const SC_PREFIX = 'scratchcard:pending:'
const ADDR = '0xAbCdEf0000000000000000000000000000000123'

const fullEntry = (over = {}) => ({
    seq: '5',
    tokenId: '7',
    requestedAt: 1000,
    userRandomNumber: '0x' + '1'.repeat(64),
    entropyProvider: '0xProV1der0000000000000000000000000000beef',
    ...over,
})

describe('buildKey', () => {
    it('includes prefix, chainId, lowercased address', () => {
        expect(buildKey(PREFIX, 31337, ADDR)).toBe('lottery:pending:31337:' + ADDR.toLowerCase())
    })
    it('returns null when any part missing', () => {
        expect(buildKey('', 31337, ADDR)).toBeNull()
        expect(buildKey(PREFIX, undefined, ADDR)).toBeNull()
        expect(buildKey(PREFIX, 31337, undefined)).toBeNull()
    })
})

describe('bucket isolation across prefix / chain / account', () => {
    let s
    beforeEach(() => { s = makeStorage() })

    it('different prefixes do not see each other', () => {
        addPending(PREFIX, 31337, ADDR, fullEntry({ seq: '1' }), s)
        addPending(SC_PREFIX, 31337, ADDR, fullEntry({ seq: '2' }), s)
        expect(readPending(PREFIX, 31337, ADDR, s).map(e => e.seq)).toEqual(['1'])
        expect(readPending(SC_PREFIX, 31337, ADDR, s).map(e => e.seq)).toEqual(['2'])
    })

    it('different chainIds are isolated', () => {
        addPending(PREFIX, 8453, ADDR, fullEntry({ seq: '1' }), s)
        expect(readPending(PREFIX, 42161, ADDR, s)).toEqual([])
    })
})

describe('addPending / readPending', () => {
    let s
    beforeEach(() => { s = makeStorage() })

    it('persists an entry with recovery fields intact', () => {
        addPending(PREFIX, 31337, ADDR, fullEntry(), s)
        const arr = readPending(PREFIX, 31337, ADDR, s)
        expect(arr).toHaveLength(1)
        expect(arr[0].userRandomNumber).toBe('0x' + '1'.repeat(64))
        expect(arr[0].entropyProvider).toBe('0xProV1der0000000000000000000000000000beef')
    })

    it('upserts by seq (no dup) and keeps newest first', () => {
        addPending(PREFIX, 31337, ADDR, fullEntry({ seq: '1' }), s)
        addPending(PREFIX, 31337, ADDR, fullEntry({ seq: '2' }), s)
        const out = addPending(PREFIX, 31337, ADDR, fullEntry({ seq: '1', requestedAt: 2000 }), s)
        expect(out.map(e => e.seq)).toEqual(['1', '2'])
        expect(out.find(e => e.seq === '1').requestedAt).toBe(2000)
    })

    it('tolerates legacy entries missing entropyProvider (no throw, undefined field)', () => {
        s.setItem(buildKey(PREFIX, 31337, ADDR), JSON.stringify([{ seq: '9', tokenId: '3', requestedAt: 1 }]))
        const arr = readPending(PREFIX, 31337, ADDR, s)
        expect(arr).toHaveLength(1)
        expect(arr[0].entropyProvider).toBeUndefined()
    })

    it('drops malformed entries and corrupt JSON', () => {
        s.setItem(buildKey(PREFIX, 31337, ADDR), JSON.stringify([{ seq: '1' }, { tokenId: '5' }, fullEntry({ seq: '2' })]))
        expect(readPending(PREFIX, 31337, ADDR, s).map(e => e.seq)).toEqual(['2'])
        s.setItem(buildKey(PREFIX, 31337, ADDR), '{not json')
        expect(readPending(PREFIX, 31337, ADDR, s)).toEqual([])
    })
})

describe('forgetPending / clearPending', () => {
    let s
    beforeEach(() => {
        s = makeStorage()
        addPending(PREFIX, 31337, ADDR, fullEntry({ seq: '1' }), s)
        addPending(PREFIX, 31337, ADDR, fullEntry({ seq: '2' }), s)
    })
    it('removes a single seq (accepts string or number)', () => {
        expect(forgetPending(PREFIX, 31337, ADDR, 1, s).map(e => e.seq)).toEqual(['2'])
        expect(forgetPending(PREFIX, 31337, ADDR, '2', s)).toEqual([])
    })
    it('clears the whole bucket', () => {
        clearPending(PREFIX, 31337, ADDR, s)
        expect(readPending(PREFIX, 31337, ADDR, s)).toEqual([])
    })
})

describe('classifyRequest — new state machine (no refund states)', () => {
    it('requested while in flight', () => {
        expect(classifyRequest({ exists: true, requestedAt: 1000 }, 3600, { nowSeconds: 1100 })).toBe('requested')
    })
    it('recoverable-timed-out once entropyTimeout passes', () => {
        expect(classifyRequest({ exists: true, requestedAt: 1000 }, 3600, { nowSeconds: 1000 + 3600 })).toBe('recoverable-timed-out')
    })
    it('recoverable-callback-failed when not timed out but Pyth callback failed', () => {
        expect(classifyRequest({ exists: true, requestedAt: 1000 }, 3600, { nowSeconds: 1100, callbackFailed: true })).toBe('recoverable-callback-failed')
    })
    it('timeout takes precedence over callbackFailed', () => {
        expect(classifyRequest({ exists: true, requestedAt: 1000 }, 3600, { nowSeconds: 9999, callbackFailed: true })).toBe('recoverable-timed-out')
    })
    it('resolved once on-chain entry is gone', () => {
        expect(classifyRequest({ exists: false }, 3600, { nowSeconds: 1100 })).toBe('resolved')
    })
})

describe('coarseStatus', () => {
    it('collapses both recoverable sub-causes to recoverable', () => {
        expect(coarseStatus('recoverable-timed-out')).toBe('recoverable')
        expect(coarseStatus('recoverable-callback-failed')).toBe('recoverable')
    })
    it('passes through requested / drawn, defaults unknown', () => {
        expect(coarseStatus('requested')).toBe('requested')
        expect(coarseStatus('drawn')).toBe('drawn')
        expect(coarseStatus('resolved')).toBe('unknown')
    })
})
