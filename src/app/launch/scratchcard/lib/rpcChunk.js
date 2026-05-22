/**
 * Run an async function over an array in bounded concurrency, then in serial
 * batches. Designed to keep parallel RPC fan-out under the rate limits of free
 * RPC tiers (Alchemy free = 25 cps; Ankr free = 30 cps). Inputs preserved
 * order in the output.
 *
 * @template T,R
 * @param {T[]} items
 * @param {number} concurrency - max in-flight calls per batch
 * @param {(item: T, index: number) => Promise<R>} fn
 * @returns {Promise<R[]>}
 */
export async function chunkedAll(items, concurrency, fn) {
    const out = new Array(items.length);
    const size = Math.max(1, concurrency | 0);
    for (let i = 0; i < items.length; i += size) {
        const slice = items.slice(i, i + size);
        const results = await Promise.all(slice.map((it, j) => fn(it, i + j)));
        for (let j = 0; j < results.length; j++) out[i + j] = results[j];
    }
    return out;
}
