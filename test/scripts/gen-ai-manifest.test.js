import { describe, it, expect } from 'vitest';
import { buildLlmsTxt } from '../../scripts/gen-ai-manifest.mjs';

const GROUPS = [
    {
        group: 'user-guide',
        title: { zh: '用户介绍', en: 'User Guide' },
        items: [{ slug: 'lottery', kind: 'topic', title: { zh: '彩票', en: 'Lottery' } }],
    },
    {
        group: 'contracts',
        title: { zh: '合约', en: 'Contracts' },
        sections: [
            {
                key: 'lottery',
                title: { zh: '彩票', en: 'Lottery' },
                items: [{ slug: 'contract-lottery', kind: 'contract', source: 'lottery', title: { zh: '入口', en: 'GreatLotto' } }],
            },
        ],
        items: [],
    },
];

describe('buildLlmsTxt', () => {
    const out = buildLlmsTxt(GROUPS, 'https://greatlotto.eth.limo');
    it('starts with an H1 and a summary blockquote', () => {
        expect(out).toMatch(/^# GreatLotto/m);
        expect(out).toMatch(/^> /m);
    });
    it('lists the AI guide first', () => {
        const guideIdx = out.indexOf('/ai-guide.en.md');
        const lotteryIdx = out.indexOf('/docs/lottery.en.md');
        expect(guideIdx).toBeGreaterThan(-1);
        expect(guideIdx).toBeLessThan(lotteryIdx);
    });
    it('links each leaf to its absolute .en.md URL under a section header', () => {
        expect(out).toContain('## User Guide');
        expect(out).toContain('[Lottery](https://greatlotto.eth.limo/docs/lottery.en.md)');
        expect(out).toContain('[GreatLotto](https://greatlotto.eth.limo/docs/contract-lottery.en.md)');
    });
    it('skips leaves whose md file is reported missing', () => {
        const out2 = buildLlmsTxt(GROUPS, 'https://greatlotto.eth.limo', (slug) => slug !== 'contract-lottery');
        expect(out2).toContain('/docs/lottery.en.md');
        expect(out2).not.toContain('/docs/contract-lottery.en.md');
    });
});

import { buildRobotsTxt, buildSitemapXml } from '../../scripts/gen-ai-manifest.mjs';

describe('buildRobotsTxt', () => {
    const out = buildRobotsTxt('https://greatlotto.eth.limo');
    it('allows major AI crawlers and points to the sitemap', () => {
        for (const ua of ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended']) {
            expect(out).toContain(`User-agent: ${ua}`);
        }
        expect(out).toContain('Allow: /');
        expect(out).toContain('Sitemap: https://greatlotto.eth.limo/sitemap.xml');
    });
});

describe('buildSitemapXml', () => {
    const out = buildSitemapXml('https://greatlotto.eth.limo', ['lottery', 'scratchcard']);
    it('emits the homepage, /docs, and one entry per slug', () => {
        expect(out).toContain('<?xml version="1.0" encoding="UTF-8"?>');
        expect(out).toContain('<loc>https://greatlotto.eth.limo/</loc>');
        expect(out).toContain('<loc>https://greatlotto.eth.limo/docs/</loc>');
        expect(out).toContain('<loc>https://greatlotto.eth.limo/docs/lottery/</loc>');
        expect(out).toContain('<loc>https://greatlotto.eth.limo/docs/scratchcard/</loc>');
    });
});

import { buildAddressSection } from '../../scripts/gen-ai-manifest.mjs';

describe('buildAddressSection', () => {
    const addr = {
        '8453': {
            payToken: { USDC: '0xUSDCbase' },
            contracts: { GreatLottoContractAddress: '0xLotto', ScratchCardContractAddress: '', GreatCoinContractAddress: '0xGLC' },
        },
        '42161': {
            payToken: { USDC: '0xUSDCarb' },
            contracts: { GreatLottoContractAddress: '0xLottoArb' },
        },
    };
    const out = buildAddressSection(addr);
    it('lists production chains by name with only non-empty addresses', () => {
        expect(out).toContain('### Base (chain 8453)');
        expect(out).toContain('### Arbitrum One (chain 42161)');
        expect(out).toContain('GreatLottoContractAddress: `0xLotto`');
        expect(out).toContain('GreatCoinContractAddress: `0xGLC`');
    });
    it('omits empty addresses', () => {
        expect(out).not.toContain('ScratchCardContractAddress');
    });
});
