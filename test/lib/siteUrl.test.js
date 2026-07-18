import { describe, it, expect, afterEach } from 'vitest';
import { siteUrl, absUrl } from '@/lib/siteUrl';

const ORIG = process.env.NEXT_PUBLIC_SITE_URL;
afterEach(() => {
    if (ORIG === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = ORIG;
});

describe('siteUrl', () => {
    it('strips trailing slashes', () => {
        process.env.NEXT_PUBLIC_SITE_URL = 'https://greatlotto.eth.limo/';
        expect(siteUrl()).toBe('https://greatlotto.eth.limo');
    });
    it('returns empty string when unset', () => {
        delete process.env.NEXT_PUBLIC_SITE_URL;
        expect(siteUrl()).toBe('');
    });
});

describe('absUrl', () => {
    it('joins base + path with a single slash', () => {
        process.env.NEXT_PUBLIC_SITE_URL = 'https://greatlotto.eth.limo';
        expect(absUrl('/docs/lottery.en.md')).toBe('https://greatlotto.eth.limo/docs/lottery.en.md');
        expect(absUrl('docs/lottery.en.md')).toBe('https://greatlotto.eth.limo/docs/lottery.en.md');
    });
    it('falls back to a root-relative path when unset', () => {
        delete process.env.NEXT_PUBLIC_SITE_URL;
        expect(absUrl('docs/lottery.en.md')).toBe('/docs/lottery.en.md');
    });
});
