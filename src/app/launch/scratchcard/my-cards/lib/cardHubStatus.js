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

// Product-agnostic watcher-status helpers (resolved-set / last-in-flight gate) live in the shared
// drawStatus lib — re-exported here so CardHub keeps importing them from cardHubStatus unchanged.
export { resolvedSeqs, resolvedKey, hasOtherInFlight } from '@/launch/lib/drawStatus';

export const FILTERS = ['waiting', 'drawing', 'drawn'];

/** Normalize a `?tab=` query value to a valid filter; defaults to 'waiting'. */
export function parseTabParam(raw) {
    return FILTERS.includes(raw) ? raw : 'waiting';
}

/**
 * In-flight draws = watched entries not yet settled. The Drawing tab shows exactly
 * these (requested / recoverable). A `settling` entry lingers here only for the brief
 * "finalizing" window until the hub confirms its minted ticket and forgets it.
 * @param {Array<{status?: string}>} watched
 */
export function drawingEntries(watched) {
    return (watched ?? []).filter((w) => w?.status !== 'drawn');
}

/** Per-filter item counts for the tab badges. */
export function counts({ waiting = [], watched = [], drawn = [] }) {
    return {
        waiting: waiting.length,
        drawing: drawingEntries(watched).length,
        drawn: drawn.length,
    };
}
