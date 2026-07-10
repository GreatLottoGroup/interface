// Pure derivation of a lottery ticket's display status from its on-chain drawState
// AND its async-draw watcher entry. Kept free of React/wagmi so it is unit-testable
// in isolation.
//
// The two sources disagree during two refresh-lag windows, and deriving from
// drawState alone is a real bug:
//   - request→refresh: drawState still None but the watcher already has a pending
//     entry → naive derivation re-shows the 开奖 button → DOUBLE-DRAW / wasted fee.
//   - callback→refresh: drawState still Requested but the watcher flipped `drawn`
//     → naive derivation is stuck at 开奖中.
// So we take BOTH and let `drawn`/active-watch win over a stale drawState.
//
// The watchEntry MUST be the one matched to this ticket by tokenId (a None ticket's
// on-chain sequenceNumber is 0, so seq-matching misses) — the container owns that map.
//
// IMPORTANT — 'unknown' does NOT force drawing. 'unknown' means the watcher found NO on-chain
// request for the stored seq (exists=false) and no fulfillment. For a None ticket that is a STALE
// / orphaned localStorage entry (the pending bucket is keyed by chainId+address with no TTL, so it
// survives a local chain reset) — treating it as 開奖中 would hide the 開獎 button forever with no
// recovery. Only 'requested'/'recoverable' (both require the on-chain request to EXIST) override a
// stale drawState=None to drawing; that is exactly the request→refresh window-1 double-draw guard
// (addPending seeds an optimistic 'requested', never 'unknown').

// drawState enum (IGreatLottoNFT): 0 None, 1 Requested, 2 Drawn
const DRAWN = 2;
const REQUESTED = 1;

// Statuses that reflect an actually-existing on-chain request (exists=true).
const ACTIVE_ONCHAIN = new Set(['requested', 'recoverable']);

export function toBig(v) {
    try { return BigInt(v ?? 0); } catch { return 0n; }
}

/**
 * @param {{ drawState?: number|bigint|string }} ticket
 * @param {{ status?: 'requested'|'recoverable'|'drawn'|'unknown' }|null} watchEntry
 * @param {bigint|number|string} [debt=0n] outstanding debt for this ticket (getDebt)
 * @returns {{ coarse: 'pending'|'drawing'|'drawn', fine: string, needsAction: boolean }}
 */
export function deriveTicketStatus(ticket, watchEntry, debt = 0n) {
    const drawState = Number(ticket?.drawState ?? 0);
    const w = watchEntry?.status;

    let coarse;
    if (drawState === DRAWN || w === 'drawn') coarse = 'drawn';
    else if (drawState === REQUESTED || ACTIVE_ONCHAIN.has(w)) coarse = 'drawing';
    else coarse = 'pending';

    // `fine` is the in-flight sub-state while drawing; for pending/drawn it mirrors coarse.
    const fine = coarse === 'drawing' ? (w ?? 'requested') : coarse;

    const needsAction = coarse === 'pending' || fine === 'recoverable' || toBig(debt) > 0n;

    return { coarse, fine, needsAction };
}

/**
 * Per-tab item counts for the filter badges. Unlike scratchcard's disjoint three-source
 * `counts()`, the lottery is a single enriched list — `all` is the total and each coarse
 * bucket is tallied from `e.coarse`.
 * @param {Array<{coarse?: 'pending'|'drawing'|'drawn'}>} enriched
 * @returns {{ all: number, pending: number, drawing: number, drawn: number }}
 */
export function countByCoarse(enriched) {
    const c = { all: 0, pending: 0, drawing: 0, drawn: 0 };
    for (const e of enriched ?? []) {
        c.all += 1;
        if (c[e?.coarse] != null) c[e.coarse] += 1;
    }
    return c;
}

/**
 * Whether any watched draw is still in flight EXCLUDING the given just-settled seqs.
 * Gates the auto-switch to `drawn`: only switch when this was the last in-flight draw,
 * so concurrent draws don't steal focus. Verbatim mirror of scratchcard's helper.
 * @param {Array<{status?: string, seq?: string}>} watched
 * @param {string[]} [excludeSeqs=[]]
 */
export function hasOtherInFlight(watched, excludeSeqs = []) {
    const excluded = new Set(excludeSeqs.map(String));
    return (watched ?? []).some((w) => w?.status !== 'drawn' && !excluded.has(String(w.seq)));
}

export default deriveTicketStatus;
