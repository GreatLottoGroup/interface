import { describe, it, expect, vi } from 'vitest'

import { classifyEntries, CALLBACK_FAILED } from '../useDrawWatcher'

const NOW = 10_000
const TIMEOUT = 3_600

const entry = (seq, over = {}) => ({
    seq, tokenId: '7', requestedAt: NOW - 100, userRandomNumber: '0x' + '1'.repeat(64),
    entropyProvider: '0xprov', blockNumber: 1, ...over,
})

describe('classifyEntries — new state machine, no refund states', () => {
    it('requested while on-chain request exists and is fresh', async () => {
        const out = await classifyEntries({
            entries: [entry('1')],
            timeoutS: TIMEOUT, now: NOW,
            readRequest: async () => ({ exists: true, requestedAt: NOW - 100 }),
            readPythStatus: async () => 1, // CALLBACK_NOT_STARTED
            findFulfilledSeqs: async () => new Set(),
        })
        expect(out['1'].status).toBe('requested')
        expect(out['1'].fine).toBe('requested')
    })

    it('recoverable (timed-out) once entropyTimeout elapses — without querying Pyth', async () => {
        const readPythStatus = vi.fn(async () => 1)
        const out = await classifyEntries({
            entries: [entry('1', { requestedAt: NOW - TIMEOUT - 1 })],
            timeoutS: TIMEOUT, now: NOW,
            readRequest: async () => ({ exists: true, requestedAt: NOW - TIMEOUT - 1 }),
            readPythStatus,
            findFulfilledSeqs: async () => new Set(),
        })
        expect(out['1'].status).toBe('recoverable')
        expect(out['1'].fine).toBe('recoverable-timed-out')
        // timed-out short-circuits the external Pyth read (matches contract gate)
        expect(readPythStatus).not.toHaveBeenCalled()
    })

    it('recoverable (callback-failed) when not timed out but Pyth reports CALLBACK_FAILED', async () => {
        const out = await classifyEntries({
            entries: [entry('1')],
            timeoutS: TIMEOUT, now: NOW,
            readRequest: async () => ({ exists: true, requestedAt: NOW - 100 }),
            readPythStatus: async () => CALLBACK_FAILED,
            findFulfilledSeqs: async () => new Set(),
        })
        expect(out['1'].status).toBe('recoverable')
        expect(out['1'].fine).toBe('recoverable-callback-failed')
    })

    it('drawn when request gone and RequestFulfilled(seq) found', async () => {
        const out = await classifyEntries({
            entries: [entry('42')],
            timeoutS: TIMEOUT, now: NOW,
            readRequest: async () => ({ exists: false }),
            readPythStatus: async () => null,
            findFulfilledSeqs: async (resolved) => new Set(resolved.map((e) => e.seq)),
        })
        expect(out['42'].status).toBe('drawn')
    })

    it('settling (not unknown) when request gone but fulfilled event not yet indexed', async () => {
        // The callback fired (exists=false) and the ticket was minted in the same tx; the
        // RequestFulfilled log just hasn't surfaced. This is the normal finalize state — the
        // consumer resolves it off the on-chain ticket, so the drawn transition never waits on getLogs.
        const out = await classifyEntries({
            entries: [entry('42')],
            timeoutS: TIMEOUT, now: NOW,
            readRequest: async () => ({ exists: false }),
            readPythStatus: async () => null,
            findFulfilledSeqs: async () => new Set(),
        })
        expect(out['42'].status).toBe('settling')
        expect(out['42'].fine).toBe('settling')
    })

    it('skips an entry whose on-chain read throws (retried next tick), classifies the rest', async () => {
        const out = await classifyEntries({
            entries: [entry('1'), entry('2')],
            timeoutS: TIMEOUT, now: NOW,
            readRequest: async (seq) => { if (seq === '1') throw new Error('rpc'); return { exists: true, requestedAt: NOW - 100 } },
            readPythStatus: async () => 1,
            findFulfilledSeqs: async () => new Set(),
        })
        expect(out['1']).toBeUndefined()
        expect(out['2'].status).toBe('requested')
    })
})
