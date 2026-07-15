// Product-agnostic semantics of the useDrawWatcher status taxonomy
// (requested | recoverable | settling | drawn | unknown), shared by BOTH the lottery
// (my-tickets) and scratchcard (my-cards) draw flows.
//
// Only the taxonomy-level predicates live here — the parts that operate purely on a
// watcher entry's `status`/`seq` and mean the same thing for every product. The
// per-product DERIVATIONS stay in their own libs, because their models differ:
//   - lottery  → ticketStatus.deriveTicketStatus (single NFT drawState + watcher)
//   - scratchcard → cardHubStatus.drawingEntries/counts (three disjoint sources)

// An on-chain request that is GONE (exists===false): the Pyth callback fired and the
// result was minted in the same tx. 'settling' = fulfilled but the consumer hasn't
// confirmed the mint yet (RequestFulfilled log not surfaced); 'drawn' = confirmed via
// getLogs. Both are "resolved" for the finalize / auto-switch flow, so that transition
// never waits on getLogs.
export const RESOLVED_STATUSES = new Set(['drawn', 'settling']);

/** Whether a watcher status means the on-chain request is gone (drawn OR settling). */
export function isResolved(status) {
    return RESOLVED_STATUSES.has(status);
}

// Max poll cycles a finalize effect waits for a resolved (exists===false) draw's minted ticket to
// become visible on-chain before forgetting the entry anyway. `settling`/`drawn` is terminal — the
// callback fired — so a ticket that never appears is either already-counted (the Drawn list was
// loaded before finalize captured its baseline) or an orphan (e.g. a local-chain reset left a stale
// localStorage seq). Bounding the wait stops a perpetual "Finalizing…" tile + a 5s refresh loop,
// while still giving a genuinely-slow RPC a few tries so the tile never vanishes before the ticket shows.
export const MAX_CONFIRM_ATTEMPTS = 3;

/**
 * Seqs of watched entries whose on-chain request is gone (drawn OR settling). The
 * finalize effect keys its refresh + forget-after-confirm on this set.
 * @param {Array<{status?: string, seq?: string}>} watched
 * @returns {string[]}
 */
export function resolvedSeqs(watched) {
    return (watched ?? []).filter((w) => isResolved(w?.status)).map((w) => String(w.seq));
}

/** Stable key for the resolved-set effect (sorted seq list). */
export function resolvedKey(watched) {
    return resolvedSeqs(watched).sort().join(',');
}

/**
 * Whether any watched draw is still in flight EXCLUDING the given just-settled seqs.
 * Gates the auto-switch to `drawn`: only switch when this was the last in-flight draw,
 * so concurrent draws don't steal focus. "In flight" = still shown in the Drawing tab =
 * any non-terminal status (NOT 'drawn') — including 'settling', which is still rendered as
 * "Finalizing…" (drawingEntries keeps `!== 'drawn'`). So a sibling that's still finalizing
 * blocks the switch until it too resolves, keeping this gate consistent with what's visible.
 * @param {Array<{status?: string, seq?: string}>} watched
 * @param {string[]} [excludeSeqs=[]]
 */
export function hasOtherInFlight(watched, excludeSeqs = []) {
    const excluded = new Set(excludeSeqs.map(String));
    return (watched ?? []).some((w) => w?.status !== 'drawn' && !excluded.has(String(w.seq)));
}
