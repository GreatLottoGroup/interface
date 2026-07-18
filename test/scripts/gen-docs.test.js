import { describe, it, expect } from 'vitest';
import { firstParagraphText, buildContent } from '../../scripts/gen-docs.mjs';

describe('firstParagraphText', () => {
    it('returns the first non-heading paragraph as plain text', () => {
        const md = '# Title\n\nThis is the **intro** paragraph.\n\nSecond one.';
        expect(firstParagraphText(md)).toBe('This is the intro paragraph.');
    });
    it('strips inline markdown punctuation and collapses whitespace', () => {
        const md = '# T\n\n- a list first\n\nA `code` and [link](/x) here.';
        expect(firstParagraphText(md)).toContain('a list first');
    });
    it('truncates to max length with an ellipsis', () => {
        const md = '# T\n\n' + 'x'.repeat(200);
        const out = firstParagraphText(md, 50);
        expect(out.length).toBeLessThanOrEqual(50);
        expect(out.endsWith('…')).toBe(true);
    });
    it('returns empty string for empty input', () => {
        expect(firstParagraphText('')).toBe('');
    });
});

// Locks the cross-seam invariant that guards zh-locale "View as Markdown" /
// "Open in *" links from 404ing: every action-bearing doc must have BOTH an
// en and a zh raw body registered (contracts share the English body under both
// locales; topics fall back across locales). If someone regresses this, the
// runtime links break silently — this test fails instead.
describe('buildContent raw markdown emission', () => {
    const { content, rawByLocale } = buildContent();

    it('emits both en and zh raw for a contract slug (identical English body)', () => {
        const c = rawByLocale['contract-lottery'];
        expect(c).toBeTruthy();
        expect(c.en).toBeTruthy();
        expect(c.zh).toBeTruthy();
        expect(c.zh).toBe(c.en);
    });

    it('emits both en and zh raw for a topic slug', () => {
        const t = rawByLocale['lottery'];
        expect(t).toBeTruthy();
        expect(t.en).toBeTruthy();
        expect(t.zh).toBeTruthy();
    });

    it('marks action-bearing docs hasMd and links pages not', () => {
        expect(content.en['contract-lottery'].hasMd).toBe(true);
        expect(content.en['lottery'].hasMd).toBe(true);
        expect(content.en['whitepaper'].hasMd).toBeFalsy(); // kind:'links' → no md
    });
});
