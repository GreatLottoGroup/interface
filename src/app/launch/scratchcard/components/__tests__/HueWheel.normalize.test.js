import { describe, it, expect } from 'vitest'
import { normalizeHue } from '../HueWheel'

// hue 0 is the contract's "auto-derive" sentinel; the picker must never emit it once Auto is
// removed. normalizeHue rounds + wraps into [0,360) then remaps 0 → 1.
describe('normalizeHue', () => {
    it('remaps 0 (auto sentinel) to 1', () => {
        expect(normalizeHue(0)).toBe(1)
        expect(normalizeHue(360)).toBe(1) // 360 wraps to 0 → 1
    })

    it('rounds to the nearest integer degree', () => {
        expect(normalizeHue(45.4)).toBe(45)
        expect(normalizeHue(45.6)).toBe(46)
    })

    it('never emits 360 for near-top float angles (the wheel emits continuous floats)', () => {
        // 359.5–359.99 round up to 360, which the contract treats as hue % 360 = 0 (auto).
        for (const raw of [359.5, 359.6, 359.9, 359.99, -0.2, -0.4]) {
            const h = normalizeHue(raw)
            expect(h).toBeGreaterThanOrEqual(1)
            expect(h).toBeLessThanOrEqual(359)
        }
    })

    it('wraps negative and >360 angles into range', () => {
        expect(normalizeHue(-10)).toBe(350)
        expect(normalizeHue(370)).toBe(10)
    })

    it('passes through valid mid-range hues', () => {
        expect(normalizeHue(175)).toBe(175)
        expect(normalizeHue(258)).toBe(258)
    })
})
