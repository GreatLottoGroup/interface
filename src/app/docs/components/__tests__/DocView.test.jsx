import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

// Deterministic fake content: `beta` exists only in en to exercise fallback.
vi.mock('@/docs/_generated/content', () => ({
    nav: [],
    content: {
        en: {
            alpha: { kind: 'topic', title: 'Alpha EN', html: '<p>alpha-en</p>', toc: [] },
            beta: { kind: 'topic', title: 'Beta EN', html: '<p>beta-en</p>', toc: [] },
        },
        zh: {
            alpha: { kind: 'topic', title: 'Alpha ZH', html: '<p>alpha-zh</p>', toc: [] },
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
