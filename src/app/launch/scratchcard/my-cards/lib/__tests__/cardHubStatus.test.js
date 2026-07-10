import { describe, it, expect } from 'vitest';

import {
    FILTERS, parseTabParam, drawingEntries, drawnSeqs, drawnKey, hasOtherInFlight, counts,
} from '../cardHubStatus';

describe('cardHubStatus', () => {
    it('FILTERS has no "all" (waiting/drawing/drawn only)', () => {
        expect(FILTERS).toEqual(['waiting', 'drawing', 'drawn']);
        expect(FILTERS).not.toContain('all');
    });

    it('parseTabParam normalizes to a valid filter, default waiting', () => {
        expect(parseTabParam('drawing')).toBe('drawing');
        expect(parseTabParam('drawn')).toBe('drawn');
        expect(parseTabParam('waiting')).toBe('waiting');
        expect(parseTabParam('all')).toBe('waiting');   // no such filter → default
        expect(parseTabParam(null)).toBe('waiting');
        expect(parseTabParam(undefined)).toBe('waiting');
    });

    it('drawingEntries excludes drawn (Drawing tab never shows settled draws)', () => {
        const watched = [
            { seq: '1', status: 'requested' },
            { seq: '2', status: 'drawn' },
            { seq: '3', status: 'recoverable' },
            { seq: '4', status: 'unknown' },
        ];
        expect(drawingEntries(watched).map((w) => w.seq)).toEqual(['1', '3', '4']);
        expect(drawingEntries(undefined)).toEqual([]);
    });

    it('drawnSeqs / drawnKey key off settled seqs only', () => {
        const watched = [
            { seq: '10', status: 'drawn' },
            { seq: '2', status: 'requested' },
            { seq: '5', status: 'drawn' },
        ];
        expect(drawnSeqs(watched).sort()).toEqual(['10', '5']);
        expect(drawnKey(watched)).toBe('10,5');   // sorted
        expect(drawnKey([])).toBe('');
    });

    it('hasOtherInFlight ignores the just-settled seqs (last-in-flight gate, F6/F10)', () => {
        const watched = [
            { seq: '1', status: 'drawn' },
            { seq: '2', status: 'requested' },
        ];
        // seq 1 just settled; seq 2 still in flight → there IS another in flight
        expect(hasOtherInFlight(watched, ['1'])).toBe(true);
        // both settled → nothing else in flight
        expect(hasOtherInFlight([{ seq: '1', status: 'drawn' }, { seq: '2', status: 'drawn' }], ['1', '2'])).toBe(false);
        // single settled, nothing else → false (safe to auto-switch)
        expect(hasOtherInFlight([{ seq: '1', status: 'drawn' }], ['1'])).toBe(false);
    });

    it('counts reports per-filter item counts', () => {
        const c = counts({
            waiting: [{}, {}],
            watched: [{ seq: '1', status: 'requested' }, { seq: '2', status: 'drawn' }],
            drawn: [{}, {}, {}],
        });
        expect(c).toEqual({ waiting: 2, drawing: 1, drawn: 3 });
    });
});
