import { describe, it, expect } from 'vitest'
import { hsl, deriveFromHue, cleanHue, buildCardFaceSvg } from '../cardFaceSvg'

// These assertions mirror ScratchCard/test/foundry/ColorPalette.t.sol — if they drift, the
// client preview no longer matches the on-chain SVG and one side must be fixed.
describe('deriveFromHue (matches ColorPalette.sol)', () => {
    it('derives the hue=46 gold gradient stops', () => {
        const p = deriveFromHue(46)
        expect(p.grad).toEqual([
            'hsl(46 85% 84%)',
            'hsl(46 65% 52%)',
            'hsl(46 70% 39%)',
            'hsl(46 86% 72%)',
        ])
        expect(p.main).toBe('hsl(46 65% 52%)')
        expect(p.deepEnd).toBe('hsl(46 70% 39%)')
        expect(p.hi).toBe('hsl(46 86% 72%)')
    })

    it('wraps hue 360 → 0', () => {
        expect(deriveFromHue(360).main).toBe('hsl(0 65% 52%)')
    })
})

describe('hsl normalization', () => {
    it('wraps out-of-range hues into [0,360)', () => {
        expect(hsl(360, 65, 52)).toBe('hsl(0 65% 52%)')
        expect(hsl(-10, 65, 52)).toBe('hsl(350 65% 52%)')
        expect(hsl(46, 65, 52)).toBe('hsl(46 65% 52%)')
    })
})

describe('cleanHue (dirty-band skip, matches ColorPalette.sol)', () => {
    it('matches the contract boundary cases', () => {
        expect(cleanHue(0)).toBe(0)
        expect(cleanHue(41)).toBe(41)
        expect(cleanHue(42)).toBe(72)
        expect(cleanHue(65)).toBe(140)
        expect(cleanHue(66)).toBe(141)
    })
})

describe('buildCardFaceSvg', () => {
    const base = {
        hue: 46,
        name: 'Lucky Star',
        price: 10,
        awards: [[200, 1], [50, 5], [20, 30], [5, 200]],
        quantity: 5000,
    }

    it('returns standalone SVG markup using the chosen hue', () => {
        const svg = buildCardFaceSvg(base)
        expect(svg.trimStart().startsWith('<svg')).toBe(true)
        expect(svg).toContain('</svg>')
        // the hue-46 main color should appear somewhere in the palette output
        expect(svg).toContain('hsl(46')
        expect(svg).toContain('Lucky Star')
    })

    it('renders the fresh (unscratched) state by default', () => {
        expect(buildCardFaceSvg(base)).toContain('SCRATCH')
    })

    it('XML-escapes user-controlled name (no raw injection)', () => {
        const svg = buildCardFaceSvg({ ...base, name: 'A<b>&"x' })
        expect(svg).not.toContain('<b>')
        expect(svg).toContain('&lt;b&gt;')
        expect(svg).toContain('&amp;')
    })

    it('truncates the raw name BEFORE escaping — never splits an entity at the boundary', () => {
        // 16 'a' then '&' at char 17: escaping first would slice "&amp;" and leave a bare "&".
        const svg = buildCardFaceSvg({ ...base, name: 'aaaaaaaaaaaaaaaa&bbbbbbbb' })
        // every '&' in the output must begin a well-formed XML entity
        const bareAmp = /&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(svg)
        expect(bareAmp).toBe(false)
    })
})
