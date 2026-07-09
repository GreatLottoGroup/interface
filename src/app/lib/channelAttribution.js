/**
 * Persistent sales-channel referral attribution.
 *
 * WHY: the `?chn=<id>` referral param only lived in the URL. Because in-app
 * navigation uses `next/link <Link>` (which does NOT preserve query params), the
 * param was lost on the first hop and the purchase attributed to nobody. This lib
 * makes the referral survive navigation / refresh / tab-reopen for a 30-day window
 * by persisting it to localStorage. The URL is the inbound signal; this store is the
 * durable source of truth read at purchase time.
 *
 * POLICY (see doc/channel-attribution-design.md §4):
 *   - last-touch: a valid inbound `chn` overwrites the stored one and refreshes ts
 *   - organic (no `chn`) visits keep the stored value untouched
 *   - non-positive-integer ids are ignored (never overwrite)
 *   - a record older than TTL_MS is treated as expired, cleared, and read as none
 *
 * Attribution is NOT sharded by account/chain: it answers "who referred this
 * visitor", which is independent of the connected wallet (unlike pendingDraws /
 * transactions, which shard per account+chain).
 *
 * The raw id stored here is UNVALIDATED. On-chain validation (does this channel
 * exist?) happens in the /launch ChannelAttributionProvider before the id is ever
 * threaded into a purchase — an unregistered non-zero channelId would revert
 * (SalesChannelInvalid) at the contract, so validation there is load-bearing.
 */

const KEY = 'channel-attribution'
const TTL_MS = 30 * 24 * 60 * 60 * 1000 // 30 days

/** localStorage accessor; null when unavailable (SSR / privacy mode). */
function _ls() {
    if (typeof window === 'undefined' || !window.localStorage) return null
    return window.localStorage
}

/**
 * Persist a referral channel id (last-touch: overwrites any existing record and
 * refreshes the timestamp). Non-positive-integer ids are ignored. Silent on
 * quota/disabled storage.
 *
 * @param {number|string|bigint} id
 * @param {Storage} [storage] - defaults to window.localStorage; inject a mock in tests
 */
export function writeChannelAttribution(id, storage = _ls()) {
    if (!storage) return
    const n = Number(id)
    if (!Number.isInteger(n) || n <= 0) return
    try {
        storage.setItem(KEY, JSON.stringify({ id: n, ts: Date.now() }))
    } catch { /* quota exceeded or storage disabled — silently drop */ }
}

/**
 * Read the persisted referral channel id, or null when none / expired / malformed.
 * An expired record (older than TTL_MS) is cleared as a side effect.
 *
 * @param {Storage} [storage]
 * @returns {number|null}
 */
export function readChannelAttribution(storage = _ls()) {
    if (!storage) return null
    try {
        const rec = JSON.parse(storage.getItem(KEY) || 'null')
        if (!rec || !Number.isInteger(rec.id) || rec.id <= 0 || typeof rec.ts !== 'number') return null
        if (Date.now() - rec.ts > TTL_MS) {
            storage.removeItem(KEY)
            return null
        }
        return rec.id
    } catch {
        return null
    }
}

/** Remove the persisted referral (used when a channel is proven not to exist). */
export function clearChannelAttribution(storage = _ls()) {
    if (!storage) return
    try { storage.removeItem(KEY) } catch { /* ignore */ }
}

export const CHANNEL_ATTRIBUTION_KEY = KEY
export const CHANNEL_ATTRIBUTION_TTL_MS = TTL_MS
