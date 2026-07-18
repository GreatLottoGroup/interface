import { describe, it, expect, afterEach } from 'vitest';
import { aiActionUrls } from '@/docs/lib/aiActionUrls';

const ORIG = process.env.NEXT_PUBLIC_SITE_URL;
afterEach(() => {
    if (ORIG === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = ORIG;
});

describe('aiActionUrls', () => {
    it('builds locale-specific md path + Claude/ChatGPT URLs with the absolute md URL encoded', () => {
        process.env.NEXT_PUBLIC_SITE_URL = 'https://greatlotto.eth.limo';
        const u = aiActionUrls('lottery', 'en');
        const enc = encodeURIComponent(
            'Read this GreatLotto documentation page and help me understand it: https://greatlotto.eth.limo/docs/lottery.en.md'
        );
        expect(u.mdPath).toBe('/docs/lottery.en.md');
        expect(u.claudeUrl).toBe(`https://claude.ai/new?q=${enc}`);
        expect(u.chatgptUrl).toBe(`https://chatgpt.com/?q=${enc}`);
    });
    it('uses the zh md file for zh locale', () => {
        process.env.NEXT_PUBLIC_SITE_URL = 'https://greatlotto.eth.limo';
        expect(aiActionUrls('scratchcard', 'zh').mdPath).toBe('/docs/scratchcard.zh.md');
    });
    it('degrades to a relative md URL in the prompt when origin is unset', () => {
        delete process.env.NEXT_PUBLIC_SITE_URL;
        const u = aiActionUrls('glc', 'en');
        expect(u.claudeUrl).toContain(encodeURIComponent('/docs/glc.en.md'));
    });
});
