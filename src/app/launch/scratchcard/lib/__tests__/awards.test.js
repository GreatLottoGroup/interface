import { describe, it, expect } from 'vitest'
import { validateAwards, normalizeAwards, getTotalBonus, calcStats, MAX_AWARD_TIERS } from '../awards'

describe('normalizeAwards', () => {
    it('drops zero-prize / zero-count entries', () => {
        const r = normalizeAwards([[1n, 1n], [0n, 5n], [10n, 0n], [2n, 3n]])
        expect(r).toEqual([[1n, 1n], [2n, 3n]])
    })

    it('coerces string + number to bigint', () => {
        const r = normalizeAwards([['100', 5], { prize: 1000n, count: '1' }])
        expect(r).toEqual([[100n, 5n], [1000n, 1n]])
    })

    it('skips empty / null / undefined fields', () => {
        const r = normalizeAwards([[1n, 1n], { prize: '', count: 5 }, null])
        expect(r).toEqual([[1n, 1n]])
    })

    it('returns [] for non-array input', () => {
        expect(normalizeAwards(null)).toEqual([])
        expect(normalizeAwards(undefined)).toEqual([])
        expect(normalizeAwards('foo')).toEqual([])
    })
})

describe('toBigInt coercion (via validateAwards quantity arg)', () => {
    it('throws on an empty/nullish value', () => {
        expect(() => validateAwards([[1n, 1n]], null)).toThrow(/empty/)
        expect(() => validateAwards([[1n, 1n]], '')).toThrow(/empty/)
    })
    it('throws on a non-integer string', () => {
        expect(() => validateAwards([[1n, 1n]], 'abc')).toThrow(/not an integer/)
    })
    it('accepts numeric strings and numbers', () => {
        expect(validateAwards([[10n, 1n]], '100').ok).toBe(true)
        expect(validateAwards([[10n, 1n]], 100).ok).toBe(true)
    })
})

describe('validateAwards — entry-level guard', () => {
    it('rejects a negative prize (survives normalize, fails prize>0)', () => {
        const r = validateAwards([[-1n, 1n]], 100n)
        expect(r.ok).toBe(false)
        expect(r.code).toBe('ErrorAwardEntryInvalid')
    })
})

describe('validateAwards — mirrors AwardUtils.sol', () => {
    it('passes when sum(counts) < quantity and entries valid', () => {
        const r = validateAwards([[1000n, 1n], [100n, 5n]], 100n)
        expect(r.ok).toBe(true)
    })

    it('rejects when sum(counts) === quantity (boundary)', () => {
        const r = validateAwards([[10n, 100n]], 100n)
        expect(r.ok).toBe(false)
        expect(r.code).toBe('ErrorAwardCountNotLessThanQuantity')
    })

    it('rejects when sum(counts) > quantity', () => {
        const r = validateAwards([[10n, 50n], [20n, 60n]], 100n)
        expect(r.ok).toBe(false)
        expect(r.code).toBe('ErrorAwardCountNotLessThanQuantity')
    })

    it('rejects when length > 20', () => {
        const big = Array.from({ length: 21 }, () => [1n, 1n])
        const r = validateAwards(big, 1000n)
        expect(r.ok).toBe(false)
        expect(r.code).toBe('ErrorAwardLengthExceedsLimit')
    })

    it('accepts exactly 20 entries (boundary)', () => {
        const list = Array.from({ length: 20 }, () => [1n, 1n])
        const r = validateAwards(list, 1000n)
        expect(r.ok).toBe(true)
    })

    it('treats zero-prize and zero-count entries as filtered (do not count)', () => {
        // raw input has empty rows that frontend MAY pass; normalize drops them
        const r = validateAwards([[10n, 50n], [0n, 999n], [100n, 0n]], 100n)
        expect(r.ok).toBe(true)
    })

    it('rejects empty awards array against zero quantity (sum=0 < q=0 fails)', () => {
        const r = validateAwards([], 0n)
        expect(r.ok).toBe(false)
        expect(r.code).toBe('ErrorAwardCountNotLessThanQuantity')
    })

    it('accepts empty awards (no winning tiers) when quantity > 0', () => {
        const r = validateAwards([], 100n)
        expect(r.ok).toBe(true)
    })
})

describe('getTotalBonus', () => {
    it('returns sum(prize × count)', () => {
        expect(getTotalBonus([[10n, 5n], [100n, 1n]])).toBe(150n)
    })

    it('skips zero rows', () => {
        expect(getTotalBonus([[10n, 5n], [0n, 99n]])).toBe(50n)
    })

    it('returns 0 for empty', () => {
        expect(getTotalBonus([])).toBe(0n)
    })
})

describe('calcStats', () => {
    it('computes probabilities, rtp, margins', () => {
        // 100 张, 单价 10, 1 张 1000 + 5 张 100 = totalBonus 1500，revenue 1000，rtp 1.5
        const s = calcStats([[1000n, 1n], [100n, 5n]], 100n, 10n)
        expect(s.totalBonus).toBe(1500n)
        expect(s.totalRevenue).toBe(1000n)
        expect(s.rtp).toBe(1.5)
        expect(s.grossMargin).toBeCloseTo(-0.5)
        expect(s.netMargin).toBeCloseTo(-0.6) // -0.5 - 0.10
        expect(s.winningCount).toBe(6n)
        expect(s.emptyCount).toBe(94n)
        expect(s.overallWinRate).toBeCloseTo(0.06)
        expect(s.tiers).toHaveLength(2)
        expect(s.tiers[0].probability).toBeCloseTo(0.01)
        expect(s.tiers[1].probability).toBeCloseTo(0.05)
    })

    it('returns 0 for rates when quantity / revenue is zero', () => {
        const s = calcStats([], 0n, 0n)
        expect(s.overallWinRate).toBe(0)
        expect(s.rtp).toBe(0)
    })

    it('respects custom feeRate', () => {
        const s = calcStats([[1n, 1n]], 10n, 1n, 0.20)
        // rtp = 1/10 = 0.1; gross = 0.9; net = 0.9 - 0.2 = 0.7
        expect(s.netMargin).toBeCloseTo(0.7)
    })
})

describe('MAX_AWARD_TIERS constant matches contract', () => {
    it('equals 20 (AwardUtils.sol MAX_AWARD_TIERS)', () => {
        expect(MAX_AWARD_TIERS).toBe(20)
    })
})
