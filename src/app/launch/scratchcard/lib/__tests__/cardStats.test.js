import { describe, it, expect } from 'vitest'
import { deriveCardStats } from '../cardStats'

describe('deriveCardStats — drawn / buyable from on-chain reads', () => {
    it('fresh issue: nothing sold, nothing drawn', () => {
        // 100 issued, no buys, no draws
        const r = deriveCardStats(
            { quantity: 100n, totalSupply: 0n },
            { remainingCards: 100n, pendingCount: 0n },
        )
        expect(r).toMatchObject({
            sold: 0n,
            remainingCards: 100n,
            pending: 0n,
            drawn: 0n,
            buyable: 100n,
        })
    })

    it('30 bought, no draws yet — sold counts but drawn stays 0', () => {
        // The bug fixed by C1: previously formula gave drawn = -30
        const r = deriveCardStats(
            { quantity: 100n, totalSupply: 30n },
            { remainingCards: 100n, pendingCount: 0n },
        )
        expect(r.sold).toBe(30n)
        expect(r.drawn).toBe(0n)
        expect(r.buyable).toBe(70n)
        expect(r.pending).toBe(0n)
        expect(r.remainingCards).toBe(100n)
    })

    it('30 bought, 10 drawn (callback completed)', () => {
        // sold dropped from 30→20 because burnCardForDraw consumed 10 cards
        // remainingCards dropped from 100→90 because draw request decremented slot pool
        const r = deriveCardStats(
            { quantity: 100n, totalSupply: 20n },
            { remainingCards: 90n, pendingCount: 0n },
        )
        expect(r.drawn).toBe(10n)
        expect(r.sold).toBe(20n)
        expect(r.buyable).toBe(80n)
    })

    it('30 bought, 10 in-flight pending, 0 drawn', () => {
        const r = deriveCardStats(
            { quantity: 100n, totalSupply: 20n },
            { remainingCards: 90n, pendingCount: 10n },
        )
        expect(r.pending).toBe(10n)
        expect(r.drawn).toBe(0n)
    })

    it('30 bought, 5 drawn + 5 in-flight', () => {
        const r = deriveCardStats(
            { quantity: 100n, totalSupply: 20n },
            { remainingCards: 90n, pendingCount: 5n },
        )
        expect(r.drawn).toBe(5n)
        expect(r.pending).toBe(5n)
    })

    it('handles undefined / null inputs', () => {
        const r = deriveCardStats(null, null)
        expect(r.quantity).toBe(0n)
        expect(r.sold).toBe(0n)
        expect(r.drawn).toBe(0n)
        expect(r.buyable).toBe(0n)
    })

    it('clamps negative deltas to 0n (defensive)', () => {
        // Should never happen on-chain but be safe
        const r = deriveCardStats(
            { quantity: 100n, totalSupply: 200n },
            { remainingCards: 200n, pendingCount: 50n },
        )
        expect(r.drawn).toBe(0n)
        expect(r.buyable).toBe(0n)
    })

    it('coerces non-bigint inputs (numbers)', () => {
        const r = deriveCardStats(
            { quantity: 100, totalSupply: 30 },
            { remainingCards: 100, pendingCount: 0 },
        )
        expect(r.quantity).toBe(100n)
        expect(r.drawn).toBe(0n)
    })
})
