import { describe, it, expect } from 'vitest'
import { deriveSeedFromCard, resolveCardSeed, paletteFromSeed, motifsFromSeed, composeCardArt } from '../cardArt'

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
        for (const k of m) expect(['coins','sparkle','ribbon','symbol','lucky','trophy','foil']).toContain(k)
    })
})

describe('composeCardArt', () => {
    it('returns full art descriptor', () => {
        const art = composeCardArt({ name: 'A', tokenId: 1n }, 8453)
        expect(art.version).toBe('v1')
        expect(art.source).toBe('derived')
        expect(art.motifs).toHaveLength(2)
        expect(art.palette.bg).toMatch(/^hsl\(/)
    })
})
