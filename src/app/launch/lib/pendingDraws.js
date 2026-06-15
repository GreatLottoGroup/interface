/**
 * Product-agnostic localStorage persistence for in-flight Pyth Entropy V2 draw
 * requests, shared by scratchcard and lottery.
 *
 * Why store: the request → callback flow is async (~10-30s, up to entropyTimeout
 * 1h). The request tx returns a `sequenceNumber` we must keep beyond the current
 * page session — the user may close the tab, switch device, or refresh before the
 * callback arrives. Storing per (prefix, chainId, address) keeps draws isolated
 * across products, wallets, and chains.
 *
 * `prefix` is REQUIRED and parameterizes the product bucket:
 *   - 'scratchcard:pending:'  (scratchcard)
 *   - 'lottery:pending:'      (lottery)
 *
 * Why a dedicated lib (not inline in the hook): the shape is small and pure, so
 * the marshalling can be unit-tested without mocking window or wagmi.
 *
 * @typedef {Object} PendingDrawEntry
 * @property {string} seq                - sequenceNumber as decimal string (uint64 → BigInt, serialized as string)
 * @property {string} tokenId            - tokenId as decimal string
 * @property {number} requestedAt        - unix seconds at request time
 * @property {string} userRandomNumber   - the bytes32 hex sent at request time; REQUIRED — it is the userContribution for manual reveal recovery
 * @property {string=} entropyProvider   - the entropy provider address snapshot at request time; manual reveal must query fortuna against THIS provider, not the current one
 * @property {number=} quantity          - draw quantity (scratchcard), 1 for lottery
 * @property {string=} txHash            - request tx hash
 * @property {number=} blockNumber       - request tx blockNumber (used as `fromBlock` lookback for events)
 * @property {string=} kind              - entrypoint label ('draw' | 'buyAndDraw' | 'requestDraw' | 'issueAndDraw')
 * @property {string=} feeWei            - paid entropy fee (wei, decimal string) — display only
 * @property {string=} payToken          - payment token address snapshot — display only
 * @property {number=} decimals          - payment token decimals snapshot — display only
 * @property {string=} coinName          - payment token name snapshot — display only
 */

/** Build a localStorage key scoped to (prefix, chainId, lowercased account). */
export function buildKey(prefix, chainId, address) {
    if (!prefix || chainId == null || !address) return null
    return `${prefix}${chainId}:${address.toLowerCase()}`
}

/** Internal: low-level read of the raw array, defensively. Returns []. */
function _readRaw(storage, key) {
    try {
        const raw = storage.getItem(key)
        if (!raw) return []
        const parsed = JSON.parse(raw)
        if (!Array.isArray(parsed)) return []
        // Keep only well-formed entries. Missing optional fields (e.g. legacy
        // entries without entropyProvider) are tolerated — consumers fall back.
        return parsed.filter((e) => e && typeof e.seq === 'string' && typeof e.tokenId === 'string')
    } catch {
        return []
    }
}

/** Internal: write the array back, JSON-encoded. Silent on quota errors. */
function _writeRaw(storage, key, arr) {
    try {
        storage.setItem(key, JSON.stringify(arr))
    } catch { /* quota exceeded or storage disabled — silently drop */ }
}

/**
 * Read all pending draw entries for (prefix, chainId, address). Empty array if
 * none / no storage available.
 *
 * @param {Storage} [storage] - defaults to window.localStorage; pass a mock in tests
 * @returns {PendingDrawEntry[]}
 */
export function readPending(prefix, chainId, address, storage = _ls()) {
    if (!storage) return []
    const key = buildKey(prefix, chainId, address)
    if (!key) return []
    return _readRaw(storage, key)
}

/**
 * Persist a new pending draw entry. Idempotent on `seq` — if the same
 * sequenceNumber is already stored, the existing entry is replaced. Newest first.
 *
 * @returns {PendingDrawEntry[]} the new full list after the upsert
 */
export function addPending(prefix, chainId, address, entry, storage = _ls()) {
    if (!storage) return []
    const key = buildKey(prefix, chainId, address)
    if (!key) return []
    const arr = _readRaw(storage, key).filter((e) => e.seq !== entry.seq)
    arr.unshift({ ...entry })
    _writeRaw(storage, key, arr)
    return arr
}

/** Remove the entry with `seq` from the (prefix, chainId, address) bucket. Returns the new list. */
export function forgetPending(prefix, chainId, address, seq, storage = _ls()) {
    if (!storage) return []
    const key = buildKey(prefix, chainId, address)
    if (!key) return []
    const seqStr = typeof seq === 'string' ? seq : String(seq)
    const arr = _readRaw(storage, key).filter((e) => e.seq !== seqStr)
    _writeRaw(storage, key, arr)
    return arr
}

/** Clear all entries for (prefix, chainId, address). */
export function clearPending(prefix, chainId, address, storage = _ls()) {
    if (!storage) return
    const key = buildKey(prefix, chainId, address)
    if (!key) return
    try { storage.removeItem(key) } catch { /* ignore */ }
}

/**
 * Pure classifier aligned to the EntropyConsumerBase state machine. Maps an
 * on-chain request snapshot + Pyth callback status into the NEW taxonomy:
 *
 *   - 'requested'                 : `exists==true`, not timed out, callback not failed → still in flight
 *   - 'recoverable-timed-out'     : `exists==true`, past requestedAt + entropyTimeout
 *   - 'recoverable-callback-failed': `exists==true`, not timed out, Pyth callbackStatus == CALLBACK_FAILED
 *   - 'resolved'                  : `exists==false` → terminal; consumer inspects fulfilled events to confirm 'drawn'
 *
 * Precedence mirrors the contract's retryRequest gate: timeout is checked before
 * callbackStatus (the contract skips the external getRequestV2 call once timed out).
 * There is intentionally NO refund state — the contract dropped claim* refunds in
 * favour of retryRequest; the only advance paths are manual reveal then retry.
 *
 * @param {{ exists: boolean, requestedAt?: bigint|number }} onChain
 * @param {number} entropyTimeoutSeconds
 * @param {{ callbackFailed?: boolean, nowSeconds?: number }} [opts]
 * @returns {'requested'|'recoverable-timed-out'|'recoverable-callback-failed'|'resolved'}
 */
export function classifyRequest(onChain, entropyTimeoutSeconds, opts = {}) {
    const exists = onChain?.exists === true
    if (!exists) return 'resolved'
    const now = opts.nowSeconds ?? Math.floor(Date.now() / 1000)
    const requestedAt = Number(onChain?.requestedAt ?? 0)
    if (entropyTimeoutSeconds > 0 && now >= requestedAt + entropyTimeoutSeconds) {
        return 'recoverable-timed-out'
    }
    if (opts.callbackFailed === true) return 'recoverable-callback-failed'
    return 'requested'
}

/** Map a fine-grained classifyRequest result to the coarse watcher status. */
export function coarseStatus(fine) {
    if (fine === 'requested') return 'requested'
    if (fine === 'recoverable-timed-out' || fine === 'recoverable-callback-failed') return 'recoverable'
    if (fine === 'drawn') return 'drawn'
    return 'unknown'
}

function _ls() {
    if (typeof window === 'undefined' || !window.localStorage) return null
    return window.localStorage
}
