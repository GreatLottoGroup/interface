/**
 * Persistent boolean UI preferences (localStorage-backed).
 *
 * WHY: payment-panel toggles ("Use Permit", "Draw immediately after buy") reset to
 * their capability/default every time a page mounts, so a user's last choice never
 * survives navigation or refresh. This lib persists a single boolean per key.
 *
 * SCOPE (see doc / plan):
 *   - USE_PERMIT_KEY is shared across ALL PayCoin sites (lottery buy, scratchcard
 *     mint/buy, open-position deposit) — one preference, remembered everywhere.
 *   - the draw-immediately keys are per product (scratchcard vs lottery) so each
 *     buy flow remembers its own habit independently.
 *
 * Values are stored as the strings 'true' / 'false'. Anything else (missing,
 * malformed, storage disabled) reads back as the caller-supplied fallback.
 *
 * The `storage` param is injectable so tests can pass a mock without a real DOM.
 */

/** localStorage accessor; null when unavailable (SSR / privacy mode). */
function _ls() {
    if (typeof window === 'undefined' || !window.localStorage) return null
    return window.localStorage
}

/**
 * Read a persisted boolean preference.
 *
 * @param {string} key
 * @param {boolean} [fallback=true] - returned when unset / malformed / storage off
 * @param {Storage} [storage] - defaults to window.localStorage; inject a mock in tests
 * @returns {boolean}
 */
export function readBoolPref(key, fallback = true, storage = _ls()) {
    if (!storage) return fallback
    try {
        const raw = storage.getItem(key)
        if (raw === 'true') return true
        if (raw === 'false') return false
        return fallback
    } catch {
        return fallback
    }
}

/**
 * Persist a boolean preference. Silent on quota / disabled storage.
 *
 * @param {string} key
 * @param {boolean} value
 * @param {Storage} [storage] - defaults to window.localStorage; inject a mock in tests
 */
export function writeBoolPref(key, value, storage = _ls()) {
    if (!storage) return
    try {
        storage.setItem(key, String(!!value))
    } catch { /* quota exceeded or storage disabled — silently drop */ }
}

// Shared across every PayCoin site — one "Use Permit" memory app-wide.
export const USE_PERMIT_KEY = 'global-use-permit'
// Per-product "Draw immediately after buy" — deliberately NOT shared between the two.
export const SCRATCHCARD_DRAW_KEY = 'scratchcard-draw-immediately'
export const LOTTERY_DRAW_KEY = 'lottery-draw-immediately'
