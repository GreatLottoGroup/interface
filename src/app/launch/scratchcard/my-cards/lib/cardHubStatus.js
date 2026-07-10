// Pure helpers for the my-cards hub's three-filter model
// (openspec change: scratchcard-draw-reveal-redesign).
//
// Unlike the lottery (single NFT + drawState state machine derived into 3 coarse
// states), scratchcard's three states are THREE DISJOINT DATA SOURCES:
//   - waiting  = held Cards (balance > 0)
//   - drawing  = in-flight draw seqs (watcher.watched, not yet 'drawn')
//   - drawn    = minted Ticket NFTs
// A draw burns the Card at request time, so a card naturally leaves `waiting`,
// enters `drawing`, then its Ticket appears in `drawn`. The filter just selects
// which source to render — no cross-list derivation. Kept free of React/wagmi so
// it is unit-testable in isolation.

export const FILTERS = ['waiting', 'drawing', 'drawn'];

/** Normalize a `?tab=` query value to a valid filter; defaults to 'waiting'. */
export function parseTabParam(raw) {
    return FILTERS.includes(raw) ? raw : 'waiting';
}

/**
 * In-flight draws = watched entries not yet settled to 'drawn'. The Drawing tab
 * shows exactly these (requested / recoverable / unknown).
 * @param {Array<{status?: string}>} watched
 */
export function drawingEntries(watched) {
    return (watched ?? []).filter((w) => w?.status !== 'drawn');
}

/**
 * Seqs that just settled to 'drawn' among watched entries — the drawnKey effect
 * keys its refresh + forget-after-confirm on this set.
 * @param {Array<{status?: string, seq?: string}>} watched
 * @returns {string[]}
 */
export function drawnSeqs(watched) {
    return (watched ?? []).filter((w) => w?.status === 'drawn').map((w) => String(w.seq));
}

/** Stable key for the drawn-set effect (sorted seq list). */
export function drawnKey(watched) {
    return drawnSeqs(watched).sort().join(',');
}

/**
 * Whether any watched draw is still in flight EXCLUDING the given just-settled
 * seqs. Used to gate the auto-switch to `drawn`: only switch when this was the
 * last in-flight draw, so concurrent draws don't steal focus (F6/F10).
 */
export function hasOtherInFlight(watched, excludeSeqs = []) {
    const excluded = new Set(excludeSeqs.map(String));
    return (watched ?? []).some((w) => w?.status !== 'drawn' && !excluded.has(String(w.seq)));
}

/** Per-filter item counts for the tab badges. */
export function counts({ waiting = [], watched = [], drawn = [] }) {
    return {
        waiting: waiting.length,
        drawing: drawingEntries(watched).length,
        drawn: drawn.length,
    };
}
