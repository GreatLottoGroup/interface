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
// IMPORTANT — neither 'settling' nor 'unknown' forces drawing. Both mean the watcher found NO
// on-chain request for the stored seq (exists=false): 'settling' = the callback fired (ticket minted,
// drawState will flip to Drawn) and we're waiting on the refresh; 'unknown' = pre-classify/read-error
// fallback. For a None ticket either is a STALE / orphaned localStorage entry (the pending bucket is
// keyed by chainId+address with no TTL, so it survives a local chain reset) — treating it as 開奖中
// would hide the 開獎 button forever with no recovery. Only 'requested'/'recoverable' (both require the
// on-chain request to EXIST) override a stale drawState=None to drawing; that is exactly the
// request→refresh window-1 double-draw guard (addPending seeds an optimistic 'requested', never
// 'settling'/'unknown'). A 'settling' entry on a drawState=Requested ticket DOES read as drawing
// (finalizing) via the drawState===REQUESTED branch below, until the refresh reads Drawn.

// Product-agnostic last-in-flight gate lives in the shared drawStatus lib — re-exported so
// tickets.jsx keeps importing hasOtherInFlight from ticketStatus unchanged.
export { hasOtherInFlight } from '@/launch/lib/drawStatus';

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
 * @param {{ status?: 'requested'|'recoverable'|'settling'|'drawn'|'unknown' }|null} watchEntry
 * @param {bigint|number|string} [debt=0n] outstanding debt for this ticket (getDebt)
 * @returns {{ coarse: 'pending'|'drawing'|'drawn', fine: string, needsAction: boolean }}
 */
export function deriveTicketStatus(ticket, watchEntry, debt = 0n) {
    const drawState = Number(ticket?.drawState ?? 0);
    const w = watchEntry?.status;
    // An in-flight watcher entry: the on-chain request was placed and the entry hasn't been
    // forgotten by the finalize effect yet. 'requested' = seeded at request / request still exists;
    // 'settling' = callback fired (exists===false) but the minted ticket isn't confirmed yet.
    const inFlight = w === 'requested' || w === 'settling';

    let coarse;
    if (w === 'drawn') {
        coarse = 'drawn';                                          // watcher confirmed (callback→refresh lag)
    } else if (drawState === DRAWN && inFlight) {
        // On-chain says Drawn, but an in-flight watcher entry survives → keep showing 开奖中
        // (finalizing) so the draw PROGRESS stays visible until the finalize effect forgets the
        // entry + switches, EXACTLY like the scratchcard (whose drawing view lives for the watcher
        // entry's lifetime). Without this, a fast Pyth callback (Arbitrum Sepolia ~1-2s) makes the
        // very next refresh read Drawn and collapse to 'drawn' before any progress is seen. The
        // finalize effect is retry-safe, so once it confirms the mint it forgets the entry and this
        // (no watcher) reads 'drawn'. A None-ticket orphan never reaches here (drawState !== DRAWN).
        coarse = 'drawing';
    } else if (drawState === DRAWN) {
        coarse = 'drawn';                                          // no in-flight entry → settled
    } else if (drawState === REQUESTED || ACTIVE_ONCHAIN.has(w)) {
        coarse = 'drawing';
    } else {
        coarse = 'pending';
    }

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

export default deriveTicketStatus;
