import { describe, it, expect } from 'vitest'

import { deriveTicketStatus } from '../ticketStatus'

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

    it('tolerates bigint/string drawState and missing debt', () => {
        expect(deriveTicketStatus({ drawState: 2n }, null).coarse).toBe('drawn')
        expect(deriveTicketStatus({ drawState: '1' }, null).coarse).toBe('drawing')
        expect(deriveTicketStatus({}, null).coarse).toBe('pending')
    })
})
