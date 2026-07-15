import { describe, it, expect } from 'vitest';

import { isResolved, resolvedSeqs, resolvedKey, hasOtherInFlight } from '../drawStatus';

// Product-agnostic watcher-status taxonomy helpers shared by lottery + scratchcard.
describe('drawStatus', () => {
    it('isResolved: only drawn / settling (on-chain request gone)', () => {
        expect(isResolved('drawn')).toBe(true);
        expect(isResolved('settling')).toBe(true);
        expect(isResolved('requested')).toBe(false);
        expect(isResolved('recoverable')).toBe(false);
        expect(isResolved('unknown')).toBe(false);
        expect(isResolved(undefined)).toBe(false);
    });

    it('resolvedSeqs / resolvedKey key off resolved seqs (drawn OR settling)', () => {
        const watched = [
            { seq: '10', status: 'drawn' },
            { seq: '2', status: 'requested' },
            { seq: '5', status: 'settling' },
            { seq: '7', status: 'recoverable' },
        ];
        expect(resolvedSeqs(watched).sort()).toEqual(['10', '5']);
        expect(resolvedKey(watched)).toBe('10,5');    // sorted
        expect(resolvedKey([])).toBe('');
        expect(resolvedSeqs(undefined)).toEqual([]);
    });

    it('hasOtherInFlight = any non-drawn sibling still shown in Drawing (last-in-flight gate)', () => {
        const watched = [
            { seq: '1', status: 'drawn' },
            { seq: '2', status: 'requested' },
        ];
        // seq 1 just drawn; seq 2 still in flight → there IS another in flight
        expect(hasOtherInFlight(watched, ['1'])).toBe(true);
        // both drawn → nothing else in flight
        expect(hasOtherInFlight([{ seq: '1', status: 'drawn' }, { seq: '2', status: 'drawn' }], ['1', '2'])).toBe(false);
        // single drawn, nothing else → false (safe to auto-switch)
        expect(hasOtherInFlight([{ seq: '1', status: 'drawn' }], ['1'])).toBe(false);
        // a sibling `settling` is still rendered in Drawing (Finalizing…) → it BLOCKS the switch until
        // it too resolves (consistent with drawingEntries, which keeps `!== 'drawn'`).
        expect(hasOtherInFlight([{ seq: '1', status: 'drawn' }, { seq: '2', status: 'settling' }], ['1'])).toBe(true);
        // a still-requested sibling also blocks
        expect(hasOtherInFlight([{ seq: '1', status: 'settling' }, { seq: '2', status: 'requested' }], ['1'])).toBe(true);
        expect(hasOtherInFlight(undefined, ['1'])).toBe(false);
    });
});
