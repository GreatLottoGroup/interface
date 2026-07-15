import { describe, it, expect } from 'vitest'

import { deriveTicketStatus, countByCoarse, hasOtherInFlight } from '../ticketStatus'

// drawState enum (IGreatLottoNFT): 0 None, 1 Requested, 2 Drawn
describe('deriveTicketStatus', () => {
    it('pending: drawState None, no watch entry', () => {
        const r = deriveTicketStatus({ drawState: 0 }, null)
        expect(r.coarse).toBe('pending')
        expect(r.fine).toBe('pending')
        expect(r.needsAction).toBe(true) // waiting to draw is actionable
    })

    it('drawing/requested', () => {
        const r = deriveTicketStatus({ drawState: 1 }, { status: 'requested' })
        expect(r.coarse).toBe('drawing')
        expect(r.fine).toBe('requested')
        expect(r.needsAction).toBe(false)
    })

    it('drawing/recoverable → needs action', () => {
        const r = deriveTicketStatus({ drawState: 1 }, { status: 'recoverable' })
        expect(r.coarse).toBe('drawing')
        expect(r.fine).toBe('recoverable')
        expect(r.needsAction).toBe(true)
    })

    it('drawing/unknown passes fine through; null watch → requested', () => {
        expect(deriveTicketStatus({ drawState: 1 }, { status: 'unknown' }).fine).toBe('unknown')
        expect(deriveTicketStatus({ drawState: 1 }, null).fine).toBe('requested')
    })

    it('drawn with no debt', () => {
        const r = deriveTicketStatus({ drawState: 2 }, null, 0n)
        expect(r.coarse).toBe('drawn')
        expect(r.fine).toBe('drawn')
        expect(r.needsAction).toBe(false)
    })

    it('drawn with debt → needs action', () => {
        const r = deriveTicketStatus({ drawState: 2 }, null, 1n)
        expect(r.coarse).toBe('drawn')
        expect(r.needsAction).toBe(true)
    })

    // Lag window 1 (request→refresh): drawState still None but watcher already requested.
    // MUST classify drawing so the card does NOT re-show the draw button (double-draw guard).
    it('lag window 1: drawState None + watch requested → drawing', () => {
        const r = deriveTicketStatus({ drawState: 0 }, { status: 'requested' })
        expect(r.coarse).toBe('drawing')
    })

    // Lag window 2 (callback→refresh): drawState still Requested but watcher flipped drawn.
    // MUST classify drawn so it is not stuck at 开奖中.
    it('lag window 2: drawState Requested + watch drawn → drawn', () => {
        const r = deriveTicketStatus({ drawState: 1 }, { status: 'drawn' })
        expect(r.coarse).toBe('drawn')
    })

    // Regression: a STALE / orphaned localStorage entry (on-chain request gone → watcher classifies
    // 'unknown') on a None ticket must NOT be treated as 开奖中 — else the 开奖 button vanishes with no
    // recovery. This is what a local anvil reset produced (pending bucket keyed by chainId+address,
    // no TTL). 'unknown' means exists=false on-chain, so it can't be a genuine in-flight draw.
    it('stale entry: drawState None + watch unknown → pending (draw button restored)', () => {
        const r = deriveTicketStatus({ drawState: 0 }, { status: 'unknown' })
        expect(r.coarse).toBe('pending')
        expect(r.needsAction).toBe(true)
    })

    // But a genuinely-requested ticket (drawState=1) with a transient 'unknown' stays drawing.
    it('drawState Requested + watch unknown → still drawing (not masked to pending)', () => {
        expect(deriveTicketStatus({ drawState: 1 }, { status: 'unknown' }).coarse).toBe('drawing')
    })

    // settling = callback fired (request gone), ticket minting/finalizing. On a still-Requested
    // ticket it reads as drawing (finalizing) via the drawState=1 branch until refresh reads Drawn.
    it('settling on a Requested ticket → drawing (finalizing), fine passes through', () => {
        const r = deriveTicketStatus({ drawState: 1 }, { status: 'settling' })
        expect(r.coarse).toBe('drawing')
        expect(r.fine).toBe('settling')
        expect(r.needsAction).toBe(false)
    })

    // Progress-visibility: while an in-flight watcher entry survives, keep showing 开奖中 even if the
    // chain already read Drawn — the finalize effect forgets the entry (after confirming the mint) and
    // THEN, with no watcher, it reads 'drawn'. Matches the scratchcard's watcher-lifetime drawing view.
    it('settling on a Drawn ticket → still drawing (finalizing) until the entry is forgotten', () => {
        expect(deriveTicketStatus({ drawState: 2 }, { status: 'settling' }).coarse).toBe('drawing')
        expect(deriveTicketStatus({ drawState: 2 }, null).coarse).toBe('drawn')   // forgotten → drawn
    })

    // The bug this fixes: a fast Pyth callback (Arbitrum Sepolia ~1-2s) drew the ticket before the
    // watcher repolled, so refresh read Drawn while the entry was still 'requested'. Keep it drawing
    // so the "waiting for Pyth Entropy" progress is visible (was: collapsed to drawn instantly).
    it('fast callback: drawState Drawn but watcher still requested → drawing (progress stays visible)', () => {
        expect(deriveTicketStatus({ drawState: 2 }, { status: 'requested' }).coarse).toBe('drawing')
    })

    // A stale recoverable watcher on a Drawn ticket is contradictory (the draw succeeded) → drawn.
    it('recoverable watcher on a Drawn ticket → drawn (draw already succeeded)', () => {
        expect(deriveTicketStatus({ drawState: 2 }, { status: 'recoverable' }).coarse).toBe('drawn')
    })

    // A stale settling entry (request gone) on a None ticket is an orphan, like unknown → pending.
    it('stale settling on a None ticket → pending (draw button restored, like unknown)', () => {
        const r = deriveTicketStatus({ drawState: 0 }, { status: 'settling' })
        expect(r.coarse).toBe('pending')
        expect(r.needsAction).toBe(true)
    })

    it('tolerates bigint/string drawState and missing debt', () => {
        expect(deriveTicketStatus({ drawState: 2n }, null).coarse).toBe('drawn')
        expect(deriveTicketStatus({ drawState: '1' }, null).coarse).toBe('drawing')
        expect(deriveTicketStatus({}, null).coarse).toBe('pending')
    })
})

describe('countByCoarse', () => {
    it('tallies all as the total and each bucket by coarse', () => {
        const enriched = [
            { coarse: 'pending' }, { coarse: 'drawing' }, { coarse: 'drawn' }, { coarse: 'pending' },
        ]
        expect(countByCoarse(enriched)).toEqual({ all: 4, pending: 2, drawing: 1, drawn: 1 })
    })

    it('empty / nullish → all zeros', () => {
        expect(countByCoarse([])).toEqual({ all: 0, pending: 0, drawing: 0, drawn: 0 })
        expect(countByCoarse(undefined)).toEqual({ all: 0, pending: 0, drawing: 0, drawn: 0 })
    })

    it('counts an unknown/missing coarse toward all only (never crashes)', () => {
        expect(countByCoarse([{ coarse: 'bogus' }, {}])).toEqual({ all: 2, pending: 0, drawing: 0, drawn: 0 })
    })
})

describe('hasOtherInFlight', () => {
    it('ignores the just-settled seqs (last-in-flight gate)', () => {
        const watched = [
            { seq: '1', status: 'drawn' },
            { seq: '2', status: 'requested' },
        ]
        // seq 1 just settled; seq 2 still in flight → there IS another in flight
        expect(hasOtherInFlight(watched, ['1'])).toBe(true)
        // both settled → nothing else in flight
        expect(hasOtherInFlight([{ seq: '1', status: 'drawn' }, { seq: '2', status: 'drawn' }], ['1', '2'])).toBe(false)
        // single settled, nothing else → false (safe to auto-switch)
        expect(hasOtherInFlight([{ seq: '1', status: 'drawn' }], ['1'])).toBe(false)
    })

    it('a sibling still shown in Drawing (settling / requested) blocks the auto-switch', () => {
        // `settling` is still rendered as Finalizing… in the Drawing tab → it blocks until it resolves.
        expect(hasOtherInFlight([{ seq: '1', status: 'drawn' }, { seq: '2', status: 'settling' }], ['1'])).toBe(true)
        // a still-requested sibling also blocks
        expect(hasOtherInFlight([{ seq: '1', status: 'settling' }, { seq: '2', status: 'requested' }], ['1'])).toBe(true)
        // only when every other sibling is terminal `drawn` does the switch proceed
        expect(hasOtherInFlight([{ seq: '1', status: 'drawn' }, { seq: '2', status: 'drawn' }], ['1'])).toBe(false)
    })

    it('tolerates nullish watched', () => {
        expect(hasOtherInFlight(undefined, ['1'])).toBe(false)
    })
})
