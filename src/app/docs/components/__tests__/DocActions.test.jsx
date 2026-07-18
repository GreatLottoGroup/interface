import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import DocActions from '../DocActions';

const ORIG = process.env.NEXT_PUBLIC_SITE_URL;

function renderActions(slug, locale = 'en') {
    return render(
        <NextIntlClientProvider locale={locale} messages={{}}>
            <DocActions slug={slug} />
        </NextIntlClientProvider>
    );
}

beforeEach(() => { process.env.NEXT_PUBLIC_SITE_URL = 'https://greatlotto.eth.limo'; });
afterEach(() => {
    if (ORIG === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = ORIG;
});

describe('DocActions', () => {
    it('renders three inline AI action links', () => {
        renderActions('lottery');
        expect(screen.getByRole('link', { name: /open in claude/i })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /open in chatgpt/i })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /view as markdown/i })).toBeInTheDocument();
    });

    it('points "View as Markdown" at the en md file under a non-Chinese locale', () => {
        renderActions('lottery', 'en');
        expect(screen.getByRole('link', { name: /view as markdown/i })).toHaveAttribute('href', '/docs/lottery.en.md');
    });

    it('points "View as Markdown" at the zh md file under a zh locale', () => {
        renderActions('scratchcard', 'zh-CN');
        expect(screen.getByRole('link', { name: /view as markdown/i })).toHaveAttribute('href', '/docs/scratchcard.zh.md');
    });

    it('encodes the absolute md URL in the Open in Claude link', () => {
        renderActions('glc', 'en');
        const href = screen.getByRole('link', { name: /open in claude/i }).getAttribute('href');
        expect(href).toContain('https://claude.ai/new?q=');
        expect(href).toContain(encodeURIComponent('https://greatlotto.eth.limo/docs/glc.en.md'));
    });
});
