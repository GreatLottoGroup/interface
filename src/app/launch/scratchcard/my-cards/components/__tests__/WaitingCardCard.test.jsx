import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import messages from '../../../../../../../messages/en.json';

vi.mock('@/launch/scratchcard/components/CardSvgImage', () => ({
    default: () => <div data-testid="card-svg" />,
}));

// Stub DrawGate — this suite tests WaitingCardCard's composition (modal wiring),
// not DrawGate's canvas/scratch internals (covered by its own tests / e2e).
vi.mock('../DrawGate', () => ({
    default: () => <div data-testid="draw-gate" />,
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

describe('WaitingCardCard — status gating (draw-while-paused)', () => {
    it('active card: draw entry is enabled, no blocking reason', () => {
        renderCard({ group: group({ status: 'active' }) });
        const btn = screen.getByTestId('card-action-open-gate');
        expect(btn).not.toBeDisabled();
        expect(screen.queryByText(/can't draw|no longer drawable/i)).toBeNull();
    });

    it('paused card: draw entry stays ENABLED with no blocking reason (pause only halts sales)', () => {
        renderCard({ group: group({ status: 'paused' }) });
        expect(screen.getByTestId('card-action-open-gate')).not.toBeDisabled();
        expect(screen.queryByText(/can't draw|no longer drawable/i)).toBeNull();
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

    it('gateOpen: renders the DrawGate inside a modal dialog (not inline)', () => {
        renderCard({ gateOpen: true });
        // Modal portals to document.body → query via screen; role=dialog + our testId
        const dialog = screen.getByTestId('draw-modal');
        expect(dialog).toHaveAttribute('role', 'dialog');
        expect(within(dialog).getByTestId('draw-gate')).toBeInTheDocument();
    });

    it('gate closed: no modal in the DOM', () => {
        renderCard({ gateOpen: false });
        expect(screen.queryByTestId('draw-modal')).toBeNull();
    });
});
