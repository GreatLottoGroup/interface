import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import messages from '../../../../../../../messages/en.json';

vi.mock('@/launch/scratchcard/components/CardSvgImage', () => ({
    default: () => <div data-testid="card-svg" />,
}));

import WaitingCardCard from '../WaitingCardCard';

const group = (over = {}) => ({
    tokenId: 7n,
    balance: 3n,
    status: 'active',
    ov: { card: { name: 'Lucky', payToken: '0x0', awards: [[10n, 2n]] } },
    ...over,
});

function renderCard(props) {
    const onOpenGate = vi.fn();
    const onCloseGate = vi.fn();
    const onDraw = vi.fn();
    const utils = render(
        <NextIntlClientProvider locale="en" messages={messages}>
            <WaitingCardCard
                group={group()}
                svgSrc={null}
                coinName="GLC"
                gateOpen={false}
                fee={{}}
                onOpenGate={onOpenGate}
                onCloseGate={onCloseGate}
                onDraw={onDraw}
                {...props}
            />
        </NextIntlClientProvider>,
    );
    return { onOpenGate, onCloseGate, onDraw, ...utils };
}

describe('WaitingCardCard — status gating (F9)', () => {
    it('active card: draw entry is enabled, no blocking reason', () => {
        renderCard({ group: group({ status: 'active' }) });
        const btn = screen.getByTestId('card-action-open-gate');
        expect(btn).not.toBeDisabled();
        expect(screen.queryByText(/can't draw|no longer drawable/i)).toBeNull();
    });

    it('paused card: draw entry disabled with a reason', () => {
        renderCard({ group: group({ status: 'paused' }) });
        expect(screen.getByTestId('card-action-open-gate')).toBeDisabled();
        // assert the reason line specifically (the status badge also says "Paused")
        expect(screen.getByText(/can't draw right now/i)).toBeInTheDocument();
    });

    it('stopped card: draw entry disabled with a reason', () => {
        renderCard({ group: group({ status: 'stopped' }) });
        expect(screen.getByTestId('card-action-open-gate')).toBeDisabled();
        expect(screen.getByText(/no longer drawable/i)).toBeInTheDocument();
    });

    it('carries a scratch-card wrapper with its token id', () => {
        const { container } = renderCard({});
        expect(container.querySelector('[data-testid="scratch-card"][data-token-id="7"]')).not.toBeNull();
    });
});
