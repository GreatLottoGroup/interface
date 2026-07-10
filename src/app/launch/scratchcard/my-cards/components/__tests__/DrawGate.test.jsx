import { describe, it, expect, vi } from 'vitest';
import { StrictMode } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';

import messages from '../../../../../../../messages/en.json';

// CardSvgImage pulls in the ScratchCardNFT hook (needs wagmi providers) — stub it out;
// this suite is about the gesture/idempotency, not artwork.
vi.mock('@/launch/scratchcard/components/CardSvgImage', () => ({
    default: () => <div data-testid="card-svg" />,
}));

import DrawGate from '../DrawGate';

const fee = { fee: 100000000000000n, withBuffer: 130000000000000n, loading: false, error: null, refresh: vi.fn() };

function renderGate({ onDraw, maxQty = 3, strict = false } = {}) {
    const draw = onDraw ?? vi.fn().mockResolvedValue(true);
    const onCancel = vi.fn();
    const ui = (
        <NextIntlClientProvider locale="en" messages={messages}>
            <DrawGate tokenId={5n} svgSrc={null} coinName="GLC" maxQty={maxQty} fee={fee} onDraw={draw} onCancel={onCancel} />
        </NextIntlClientProvider>
    );
    const utils = render(strict ? <StrictMode>{ui}</StrictMode> : ui);
    return { draw, onCancel, ...utils };
}

// In jsdom, canvas.getContext('2d') is unimplemented → ScratchOverlay falls back to the
// FoilCover button (labelled with the scratch label). Clicking it fires onReveal.
const foil = () => screen.getByRole('button', { name: /scratch to draw/i });

describe('DrawGate', () => {
    it('quantity: defaults to 1, "All" sets it to the cap min(balance,10)', async () => {
        const user = userEvent.setup();
        renderGate({ maxQty: 3 });
        const qtyInput = screen.getByTestId('draw-gate-qty').querySelector('input');
        expect(qtyInput.value).toBe('1');
        await user.click(screen.getByRole('button', { name: /all \(3\)/i }));
        expect(qtyInput.value).toBe('3');
        // scratch label reflects the chosen quantity
        expect(screen.getByRole('button', { name: /scratch to draw × 3/i })).toBeInTheDocument();
    });

    it('quantity input is clamped to the cap', async () => {
        const user = userEvent.setup();
        renderGate({ maxQty: 3 });
        const qtyInput = screen.getByTestId('draw-gate-qty').querySelector('input');
        await user.clear(qtyInput);
        await user.type(qtyInput, '9');
        expect(Number(qtyInput.value)).toBeLessThanOrEqual(3);
    });

    it('scratch fires exactly ONE draw', async () => {
        const user = userEvent.setup();
        const { draw } = renderGate({ onDraw: vi.fn().mockResolvedValue(true) });
        await user.click(foil());
        await waitFor(() => expect(draw).toHaveBeenCalledTimes(1));
        // DrawGate calls onDraw(qty); the (tokenId, qty) wrapping lives in WaitingCardCard.
        expect(draw).toHaveBeenCalledWith(1);
    });

    it('StrictMode double-invocation still fires only ONE draw (submittedRef guard, F7)', async () => {
        const user = userEvent.setup();
        const { draw } = renderGate({ onDraw: vi.fn().mockResolvedValue(true), strict: true });
        await user.click(foil());
        await waitFor(() => expect(draw).toHaveBeenCalledTimes(1));
        // give any StrictMode double-invoke a chance to (wrongly) fire a second draw
        await new Promise((r) => setTimeout(r, 20));
        expect(draw).toHaveBeenCalledTimes(1);
    });

    it('failed draw re-arms the gesture (bumped key remounts ScratchOverlay, F2)', async () => {
        const user = userEvent.setup();
        const draw = vi.fn()
            .mockResolvedValueOnce(false)   // first attempt fails
            .mockResolvedValueOnce(true);   // second succeeds
        renderGate({ onDraw: draw });
        await user.click(foil());
        await waitFor(() => expect(draw).toHaveBeenCalledTimes(1));
        // after failure the foil comes back (re-armed) — click again
        const foil2 = await screen.findByRole('button', { name: /scratch to draw/i });
        await user.click(foil2);
        await waitFor(() => expect(draw).toHaveBeenCalledTimes(2));
    });
});
