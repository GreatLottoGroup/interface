import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

// Deterministic fake content: `beta` exists only in en to exercise fallback.
vi.mock('@/docs/_generated/content', () => ({
    nav: [],
    content: {
        en: {
            alpha: { kind: 'topic', title: 'Alpha EN', html: '<p>alpha-en</p>', toc: [], hasMd: true },
            beta: { kind: 'topic', title: 'Beta EN', html: '<p>beta-en</p>', toc: [] },
            wp: { kind: 'links', title: 'WP EN', html: '', toc: [], links: [] },
            nomd: { kind: 'topic', title: 'No MD', html: '<p>x</p>', toc: [] },
        },
        zh: {
            alpha: { kind: 'topic', title: 'Alpha ZH', html: '<p>alpha-zh</p>', toc: [], hasMd: true },
        },
    },
}));

import DocView from '../DocView';

const messages = { Docs: { notFound: 'NOTFOUND', onThisPage: 'On this page', whitepaperIntro: '' } };

function renderDoc(slug, locale) {
    return render(
        <NextIntlClientProvider locale={locale} messages={messages}>
            <DocView slug={slug} />
        </NextIntlClientProvider>
    );
}

describe('DocView locale fallback', () => {
    it('renders zh content for a zh-* UI locale', () => {
        renderDoc('alpha', 'zh-CN');
        expect(screen.getByText('Alpha ZH')).toBeInTheDocument();
        expect(screen.getByText('alpha-zh')).toBeInTheDocument();
    });

    it('renders en content for a non-Chinese locale', () => {
        renderDoc('alpha', 'fr');
        expect(screen.getByText('Alpha EN')).toBeInTheDocument();
    });

    it('falls back to en when the zh doc is missing', () => {
        renderDoc('beta', 'zh-HK');
        expect(screen.getByText('Beta EN')).toBeInTheDocument();
    });

    it('shows notFound for an unknown slug', () => {
        renderDoc('missing', 'en');
        expect(screen.getByText('NOTFOUND')).toBeInTheDocument();
    });
});

describe('DocView AI actions', () => {
    it('renders the AI action row for a topic that has an md file', () => {
        renderDoc('alpha', 'en');
        expect(screen.getByRole('link', { name: /view as markdown/i })).toBeInTheDocument();
    });
    it('does not render the row for a links page', () => {
        renderDoc('wp', 'en');
        expect(screen.queryByRole('link', { name: /view as markdown/i })).not.toBeInTheDocument();
    });
    it('does not render the row for a doc without an md file (hasMd falsy)', () => {
        renderDoc('nomd', 'en');
        expect(screen.queryByRole('link', { name: /view as markdown/i })).not.toBeInTheDocument();
    });
});
