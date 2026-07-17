import { describe, it, expect } from 'vitest'
import {
    prizeValue, comb, PRIZE_TIERS, TOTAL_OUTCOMES,
    OVERALL_WIN_RATE, RETURN_RATE, PRIZE_LEVEL_BASE, TOP_BONUS_FLAG,
} from '../prizeTiers'

describe('comb', () => {
    it('computes exact binomials used by the game', () => {
        expect(comb(46, 6)).toBe(9366819)
        expect(comb(40, 6)).toBe(3838380)
        expect(comb(6, 3)).toBe(20)
        expect(comb(5, 0)).toBe(1)
        expect(comb(3, 5)).toBe(0)  // k > n
    })
})

describe('prizeValue mirrors DrawUtils._prizeValue', () => {
    // 原表：[[0,2],[0,2],[1,5],[2,50],[50,500],[1000,5000],[50000,888]]
    it('matches the 7×2 table', () => {
        expect([prizeValue(0, 0), prizeValue(0, 1)]).toEqual([0, 2])
        expect([prizeValue(1, 0), prizeValue(1, 1)]).toEqual([0, 2])
        expect([prizeValue(2, 0), prizeValue(2, 1)]).toEqual([1, 5])
        expect([prizeValue(3, 0), prizeValue(3, 1)]).toEqual([2, 50])
        expect([prizeValue(4, 0), prizeValue(4, 1)]).toEqual([50, 500])
        expect([prizeValue(5, 0), prizeValue(5, 1)]).toEqual([1000, 5000])
        expect([prizeValue(6, 0), prizeValue(6, 1)]).toEqual([50000, TOP_BONUS_FLAG])
    })
})

describe('aggregate rates match the contract comment', () => {
    it('TOTAL_OUTCOMES = C(46,6) × 16', () => {
        expect(TOTAL_OUTCOMES).toBe(149869104)
    })
    // These two are the whole point: they lock the frontend combinatorics to the
    // figures documented in DrawUtils.sol (中奖率 22.07% / 返奖率 52.69%).
    it('OVERALL_WIN_RATE rounds to 22.07%', () => {
        expect((OVERALL_WIN_RATE * 100).toFixed(2)).toBe('22.07')
    })
    it('RETURN_RATE (excl. jackpot) rounds to 52.69%', () => {
        expect((RETURN_RATE * 100).toFixed(2)).toBe('52.69')
    })
})

describe('PRIZE_TIERS', () => {
    it('lists all 12 winning tiers', () => {
        expect(PRIZE_TIERS).toHaveLength(12)
    })

    it('is sorted by win rate ascending (rarest first), jackpot on top', () => {
        expect(PRIZE_TIERS[0].isJackpot).toBe(true)
        expect(PRIZE_TIERS[0]).toMatchObject({ frontHits: 6, backHit: 1, prizeWei: null })
        // probability never decreases down the list
        for (let i = 1; i < PRIZE_TIERS.length; i++) {
            expect(PRIZE_TIERS[i].probability).toBeGreaterThanOrEqual(PRIZE_TIERS[i - 1].probability)
        }
        // equal-prize tiers ($50: 4+0 vs 3+1) break by win rate: 4+0 (0.12%) before 3+1 (0.13%)
        const idx = (f, b) => PRIZE_TIERS.findIndex((t) => t.frontHits === f && t.backHit === b)
        expect(idx(4, 0)).toBeLessThan(idx(3, 1))
        // most common tier last: front2 + no back = 1 GLC
        const last = PRIZE_TIERS[PRIZE_TIERS.length - 1]
        expect(last).toMatchObject({ frontHits: 2, backHit: 0 })
        expect(last.prizeWei).toBe(1n * PRIZE_LEVEL_BASE)
    })

    it('has correct outcomes / odds for representative tiers', () => {
        const jackpot = PRIZE_TIERS[0]
        expect(jackpot.outcomes).toBe(1)
        expect(jackpot.oddsOneIn).toBe(149869104)
        const second = PRIZE_TIERS[1] // front6 back0
        expect(second.outcomes).toBe(15)
    })

    it('non-jackpot tiers carry a positive bigint prizeWei', () => {
        for (const t of PRIZE_TIERS) {
            if (t.isJackpot) continue
            expect(typeof t.prizeWei).toBe('bigint')
            expect(t.prizeWei > 0n).toBe(true)
        }
    })
})

describe('per-tier returnRate', () => {
    it('jackpot tier has null returnRate (dynamic)', () => {
        expect(PRIZE_TIERS[0].returnRate).toBeNull()
    })
    it('non-jackpot returnRates sum to the overall 52.69%', () => {
        const sum = PRIZE_TIERS.reduce((s, t) => s + (t.returnRate ?? 0), 0)
        expect((sum * 100).toFixed(2)).toBe('52.69')
    })
    it('lowest tier (front2, no back) returns 13.72%', () => {
        const last = PRIZE_TIERS[PRIZE_TIERS.length - 1]
        expect((last.returnRate * 100).toFixed(2)).toBe('13.72')
    })
})
