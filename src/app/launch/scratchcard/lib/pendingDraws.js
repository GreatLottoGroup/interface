/**
 * localStorage persistence for in-flight Pyth Entropy V2 draw requests.
 *
 * Why store: the request → callback flow is async (~10-30s, max 1h). The
 * request tx returns a `sequenceNumber` we have to keep beyond the current
 * page session — a user may close the tab, switch device, or just refresh
 * before the callback arrives. Storing per (chainId, address) keeps draws
 * isolated when the user changes wallet / chain.
 *
 * Why a dedicated lib (not just inline in the hook): the shape is small and
 * pure-functional, so we can unit test the marshalling logic without mocking
 * window or wagmi.
 */

const STORAGE_PREFIX = 'scratchcard:pending:';

/** Build a localStorage key scoped to (chainId, lowercased account). */
export function buildKey(chainId, address) {
    if (chainId == null || !address) return null;
    return `${STORAGE_PREFIX}${chainId}:${address.toLowerCase()}`;
}

/**
 * @typedef {Object} PendingDrawEntry
 * @property {string} seq             - sequence number as decimal string (uint64 fits in BigInt; we serialize as string)
 * @property {string} tokenId         - card tokenId as decimal string
 * @property {number} quantity        - draw quantity (1..MAX_DRAW_QUANTITY)
 * @property {number} requestedAt     - unix seconds at request time
 * @property {string=} txHash         - request tx hash, if known
 * @property {number=} blockNumber    - request tx blockNumber (used as `fromBlock` lookback for events)
 * @property {'draw'|'buyAndDraw'} kind - which entrypoint produced this pending
 * @property {string} userRandomNumber - the bytes32 hex that was sent (debug/audit only — do NOT reuse)
 * @property {string=} feeWei         - paid entropy fee (in wei, as decimal string) — for display
 */

/** Internal: low-level read of the raw array, defensively. Returns []. */
function _readRaw(storage, key) {
    try {
        const raw = storage.getItem(key);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.filter((e) => e && typeof e.seq === 'string' && typeof e.tokenId === 'string');
    } catch {
        return [];
    }
}

/** Internal: write the array back, JSON-encoded. Silent on quota errors. */
function _writeRaw(storage, key, arr) {
    try {
        storage.setItem(key, JSON.stringify(arr));
    } catch { /* quota exceeded or storage disabled — silently drop */ }
}

/**
 * Read all pending draw entries for (chainId, address). Empty array if none /
 * no storage available.
 *
 * @param {number|string} chainId
 * @param {string|undefined} address
 * @param {Storage} [storage] - defaults to window.localStorage; pass mock in tests
 * @returns {PendingDrawEntry[]}
 */
export function readPendingDraws(chainId, address, storage = _ls()) {
    if (!storage) return [];
    const key = buildKey(chainId, address);
    if (!key) return [];
    return _readRaw(storage, key);
}

/**
 * Persist a new pending draw entry. Idempotent on `seq` — if the same
 * sequenceNumber is already stored, the existing entry is replaced.
 *
 * @returns {PendingDrawEntry[]} the new full list after the upsert
 */
export function addPendingDraw(chainId, address, entry, storage = _ls()) {
    if (!storage) return [];
    const key = buildKey(chainId, address);
    if (!key) return [];
    const arr = _readRaw(storage, key).filter((e) => e.seq !== entry.seq);
    arr.unshift({ ...entry });
    _writeRaw(storage, key, arr);
    return arr;
}

/** Remove the entry with `seq` from the (chainId, address) bucket. Returns the new list. */
export function removePendingDraw(chainId, address, seq, storage = _ls()) {
    if (!storage) return [];
    const key = buildKey(chainId, address);
    if (!key) return [];
    const seqStr = typeof seq === 'string' ? seq : String(seq);
    const arr = _readRaw(storage, key).filter((e) => e.seq !== seqStr);
    _writeRaw(storage, key, arr);
    return arr;
}

/** Clear all entries for (chainId, address). */
export function clearPendingDraws(chainId, address, storage = _ls()) {
    if (!storage) return;
    const key = buildKey(chainId, address);
    if (!key) return;
    try { storage.removeItem(key); } catch { /* ignore */ }
}

/**
 * Three-state classifier from on-chain `pendingDraw(seq)` + a "now" clock.
 *
 * - `pending`: still waiting (callback not yet processed, not past timeout).
 * - `timed-out`: requestedAt + entropyTimeout has passed → user can claimTimedOutDraw.
 * - `resolved`: pending entry was deleted on-chain. Either:
 *     - callback succeeded and `mintTicket(s)` ran (look at ScratchCardDrawn events to render result), OR
 *     - user already claimed timeout / failure refund (events ScratchCardDrawTimedOut / Callback Failed).
 *   The caller is expected to inspect events for the exact terminal state.
 *
 * Note: this does NOT detect "callback failed but not yet claimed". For that the
 * caller must read the Pyth Entropy contract's getRequestV2(...).callbackStatus.
 *
 * @param {{ exists: boolean, requestedAt?: bigint|number }} onChain - pendingDraw struct (or shaped subset)
 * @param {number} entropyTimeoutSeconds
 * @param {number} [nowSeconds=Math.floor(Date.now()/1000)]
 * @returns {'pending' | 'timed-out' | 'resolved'}
 */
export function classifyDrawState(onChain, entropyTimeoutSeconds, nowSeconds) {
    const exists = onChain?.exists === true;
    if (!exists) return 'resolved';
    const now = nowSeconds ?? Math.floor(Date.now() / 1000);
    const requestedAt = Number(onChain?.requestedAt ?? 0);
    if (entropyTimeoutSeconds > 0 && now > requestedAt + entropyTimeoutSeconds) {
        return 'timed-out';
    }
    return 'pending';
}

function _ls() {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
}
