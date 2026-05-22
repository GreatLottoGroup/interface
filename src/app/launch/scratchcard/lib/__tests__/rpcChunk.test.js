import { describe, it, expect } from 'vitest'

import { chunkedAll } from '../rpcChunk'

describe('chunkedAll', () => {
    it('preserves input order in the output', async () => {
        const input = [1, 2, 3, 4, 5, 6, 7]
        const out = await chunkedAll(input, 3, async (x) => x * 2)
        expect(out).toEqual([2, 4, 6, 8, 10, 12, 14])
    })

    it('passes the index as second arg', async () => {
        const seen = []
        await chunkedAll(['a', 'b', 'c'], 2, async (x, i) => { seen.push([x, i]); return x })
        expect(seen).toEqual([['a', 0], ['b', 1], ['c', 2]])
    })

    it('caps in-flight concurrency to the requested batch size', async () => {
        let inFlight = 0
        let peak = 0
        const tasks = Array.from({ length: 12 }, (_, i) => i)
        await chunkedAll(tasks, 3, async () => {
            inFlight += 1
            peak = Math.max(peak, inFlight)
            // Yield once so all in-batch promises overlap before any resolves
            await new Promise((r) => setTimeout(r, 1))
            inFlight -= 1
        })
        expect(peak).toBeLessThanOrEqual(3)
        expect(peak).toBeGreaterThan(1) // sanity: we did parallelize within a batch
    })

    it('handles empty input', async () => {
        const out = await chunkedAll([], 5, async (x) => x)
        expect(out).toEqual([])
    })

    it('clamps non-positive concurrency to 1 (serial)', async () => {
        let peak = 0, inFlight = 0
        await chunkedAll([1, 2, 3], 0, async () => {
            inFlight += 1; peak = Math.max(peak, inFlight)
            await new Promise((r) => setTimeout(r, 1))
            inFlight -= 1
        })
        expect(peak).toBe(1)
    })

    it('propagates errors from the worker', async () => {
        await expect(chunkedAll([1, 2, 3], 2, async (x) => {
            if (x === 2) throw new Error('boom')
            return x
        })).rejects.toThrow('boom')
    })
})
