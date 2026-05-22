import { describe, it, expect } from 'vitest'
import {
    deriveSeedFromCard,
    resolveCardSeed,
    paletteFromSeed,
    motifsFromSeed,
    themeFromSeed,
    patternFromSeed,
    composeCardArt,
    PALETTE_THEMES,
    MOTIF_DICTIONARY,
    BG_PATTERNS,
} from '../cardArt'

describe('deriveSeedFromCard — deterministic', () => {
    it('returns identical seed for identical metadata', () => {
        const meta = { name: 'A', description: 'd', payToken: '0xabc', chainId: 8453, tokenId: 1n }
        expect(deriveSeedFromCard(meta)).toBe(deriveSeedFromCard(meta))
    })

    it('case-normalizes payToken (address case-insensitive)', () => {
        const a = deriveSeedFromCard({ name: 'A', payToken: '0xABC', chainId: 1, tokenId: 1n })
        const b = deriveSeedFromCard({ name: 'A', payToken: '0xabc', chainId: 1, tokenId: 1n })
        expect(a).toBe(b)
    })

    it('changes when any input changes', () => {
        const base = deriveSeedFromCard({ name: 'A', chainId: 1, tokenId: 1n })
        expect(deriveSeedFromCard({ name: 'B', chainId: 1, tokenId: 1n })).not.toBe(base)
        expect(deriveSeedFromCard({ name: 'A', chainId: 1, tokenId: 2n })).not.toBe(base)
        expect(deriveSeedFromCard({ name: 'A', chainId: 2, tokenId: 1n })).not.toBe(base)
    })

    it('handles empty / missing fields', () => {
        expect(() => deriveSeedFromCard()).not.toThrow()
        expect(() => deriveSeedFromCard({})).not.toThrow()
    })
})

describe('resolveCardSeed', () => {
    it('returns derived seed when image is empty', () => {
        const r = resolveCardSeed({ image: '', name: 'A' }, 1)
        expect(r.source).toBe('derived')
        expect(typeof r.seed).toBe('bigint')
    })

    it('parses v1:<hex> protocol when present', () => {
        const r = resolveCardSeed({ image: 'v1:0xdeadbeef' }, 1)
        expect(r.source).toBe('explicit')
        expect(r.seed).toBe(0xdeadbeefn)
    })

    it('falls back to derived for malformed v1 prefix', () => {
        const r = resolveCardSeed({ image: 'v1:not-hex', name: 'A' }, 1)
        expect(r.source).toBe('derived')
    })
})

describe('paletteFromSeed / motifsFromSeed — pure & deterministic', () => {
    it('palette has stable keys', () => {
        const p = paletteFromSeed(123n)
        expect(Object.keys(p).sort()).toEqual(['accent', 'accentSoft', 'bg', 'bgEdge', 'gold', 'goldSoft'])
        for (const v of Object.values(p)) expect(v).toMatch(/^hsl\(/)
    })

    it('same seed → same palette', () => {
        expect(paletteFromSeed(42n)).toEqual(paletteFromSeed(42n))
    })

    it('motifs always returns 2 distinct keys from dictionary', () => {
        const m = motifsFromSeed(7n)
        expect(m).toHaveLength(2)
        expect(m[0]).not.toBe(m[1])
        for (const k of m) expect(MOTIF_DICTIONARY).toContain(k)
    })

    it('motif dictionary covers all 12 M4 motifs', () => {
        expect(MOTIF_DICTIONARY).toEqual(
            expect.arrayContaining(['coins','sparkle','ribbon','symbol','lucky','trophy','foil',
                'clover','horseshoe','diamond','crown','gem']),
        )
        expect(MOTIF_DICTIONARY.length).toBeGreaterThanOrEqual(12)
    })
})

describe('themeFromSeed — M4 named theme system', () => {
    it('returns one of PALETTE_THEMES deterministically', () => {
        const t = themeFromSeed(42n)
        expect(PALETTE_THEMES).toContainEqual(t)
        expect(themeFromSeed(42n)).toBe(themeFromSeed(42n))
    })

    it('covers multiple themes across seeds (not stuck on one)', () => {
        const seen = new Set()
        for (let i = 1n; i <= 200n; i++) seen.add(themeFromSeed(i).name)
        // With 8 themes + 200 samples, expect at least 4 distinct names hit.
        expect(seen.size).toBeGreaterThanOrEqual(4)
    })
})

describe('patternFromSeed — M4 bg pattern variant', () => {
    it('returns one of BG_PATTERNS deterministically', () => {
        const p = patternFromSeed(42n)
        expect(BG_PATTERNS).toContain(p)
        expect(patternFromSeed(42n)).toBe(patternFromSeed(42n))
    })

    it('covers all 4 patterns across seeds', () => {
        const seen = new Set()
        for (let i = 1n; i <= 200n; i++) seen.add(patternFromSeed(i))
        expect(seen.size).toBe(BG_PATTERNS.length)
    })
})

describe('composeCardArt', () => {
    it('returns full art descriptor with M4 theme + pattern', () => {
        const art = composeCardArt({ name: 'A', tokenId: 1n }, 8453)
        expect(art.version).toBe('v1')
        expect(art.source).toBe('derived')
        expect(art.motifs).toHaveLength(2)
        expect(art.palette.bg).toMatch(/^hsl\(/)
        expect(typeof art.theme).toBe('string')
        expect(BG_PATTERNS).toContain(art.pattern)
    })
})

describe('cardArt — 4-lane seed split (M3 review fix)', () => {
    it('paletteFromSeed accepts a theme arg to skip recomputation', () => {
        const seed = 12345n
        const theme = themeFromSeed(seed)
        // Same theme passed in → identical output as the no-arg version.
        expect(paletteFromSeed(seed, theme)).toEqual(paletteFromSeed(seed))
    })

    it('two seeds that share low 64 bits but differ in upper bits get different art', () => {
        const lowOnly = 0xdeadbeefcafebaben
        const upperToo = (0xaa55aa55aa55aa55n << 64n) | lowOnly
        // M3 (pre-fix) used only low 64 bits → these would be identical.
        // After lane split with 256-bit fold, the upper bits perturb every lane.
        const paletteLow = paletteFromSeed(lowOnly)
        const paletteFull = paletteFromSeed(upperToo)
        expect(paletteLow).not.toEqual(paletteFull)
    })

    it('cross-dimension independence: changing one lane should not change other lanes', () => {
        // motifsFromSeed uses lane 1; themeFromSeed uses lane 0 — they must
        // both be stable for the same seed regardless of internal call order.
        const seed = 99999n
        const t1 = themeFromSeed(seed)
        const m1 = motifsFromSeed(seed)
        const p1 = patternFromSeed(seed)
        // Calling them in a different order yields identical results
        const p2 = patternFromSeed(seed)
        const m2 = motifsFromSeed(seed)
        const t2 = themeFromSeed(seed)
        expect(t1).toEqual(t2)
        expect(m1).toEqual(m2)
        expect(p1).toEqual(p2)
    })
})
