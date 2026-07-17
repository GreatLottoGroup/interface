import { describe, it, expect } from 'vitest';

import { docLocaleOf } from '../docLocale';

describe('docLocaleOf', () => {
    it('maps any zh-* UI locale to zh', () => {
        expect(docLocaleOf('zh-CN')).toBe('zh');
        expect(docLocaleOf('zh-HK')).toBe('zh');
        expect(docLocaleOf('ZH')).toBe('zh');
    });

    it('maps every non-Chinese locale to en', () => {
        for (const l of ['en', 'fr', 'es', 'pt', 'ja']) {
            expect(docLocaleOf(l)).toBe('en');
        }
    });

    it('falls back to en for nullish / non-string input', () => {
        expect(docLocaleOf(undefined)).toBe('en');
        expect(docLocaleOf(null)).toBe('en');
        expect(docLocaleOf(123)).toBe('en');
    });
});
