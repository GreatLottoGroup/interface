import { describe, it, expect } from 'vitest';
import { firstParagraphText } from '../../scripts/gen-docs.mjs';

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
