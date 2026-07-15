import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';

import messages from '../../../../../../messages/en.json';

// getCard is fetched inside DrawProgress to resolve the source-card name for the
// header. Hoist a spy so the module mock can close over it; CardSvgImage pulls the
// same NFT hook (needs wagmi) so stub it — this suite is about the state machine +
// name resolution, not artwork.
const H = vi.hoisted(() => ({ getCard: vi.fn() }));
vi.mock('@/launch/scratchcard/components/CardSvgImage', () => ({ default: () => <div data-testid="card-svg" /> }));
vi.mock('@/launch/hooks/contracts/ScratchCardNFT', () => ({ default: () => ({ getCard: H.getCard }) }));

import DrawProgress from '../DrawProgress';

function renderProgress(entry, props = {}) {
    return render(
        <NextIntlClientProvider locale="en" messages={messages}>
            <DrawProgress entry={entry} {...props} />
        </NextIntlClientProvider>,
    );
}

const baseEntry = { seq: '42', tokenId: '5', quantity: 2, coinName: 'GLC', decimals: 18, requestedAt: 1000 };

beforeEach(() => {
    H.getCard.mockReset();
    H.getCard.mockResolvedValue({ name: 'Good1' });
});

describe('DrawProgress (card tile)', () => {
    it('header: resolves the source-card name via getCard, shows name + #tokenId + seq', async () => {
        const { container } = renderProgress({ ...baseEntry, status: 'requested' });
        await waitFor(() => expect(screen.getByText('Good1')).toBeInTheDocument());
        expect(H.getCard).toHaveBeenCalledWith('5');
        expect(container.textContent).toContain('#5');       // card tokenId under the name
        expect(container.textContent).toContain('seq #42');
        expect(container.textContent).toContain('qty 2');
    });

    it('header: falls back to "Card #<id>" when getCard rejects (burned/unreadable)', async () => {
        H.getCard.mockRejectedValueOnce(new Error('reverted'));
        renderProgress({ ...baseEntry, status: 'requested' });
        // fallback renders synchronously; the failed fetch never overwrites it.
        expect(await screen.findByText('Card #5')).toBeInTheDocument();
        expect(screen.queryByText('Good1')).toBeNull();
    });

    it('recoverable: exposes manual-reveal + re-draw; manual reveal invokes onReveal(entry)', async () => {
        const user = userEvent.setup();
        const onReveal = vi.fn().mockResolvedValue(undefined);
        const onRetry = vi.fn();
        const entry = { ...baseEntry, status: 'recoverable' };
        renderProgress(entry, { onReveal, onRetry, onForget: vi.fn() });

        const revealBtn = screen.getByRole('button', { name: /manual reveal/i });
        expect(revealBtn).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /re-draw/i })).toBeInTheDocument();

        await user.click(revealBtn);
        expect(onReveal).toHaveBeenCalledWith(entry);
    });

    it('drawn: shows the bonus with the entry coin; NO dismiss (settling/drawn auto-resolve)', async () => {
        const onForget = vi.fn();
        // DrawProgress.renderBonus does formatUnits(bonus, entry.decimals) directly (unlike
        // DrawnTicketCard's whole-token scaling), so use decimals:0 to assert a clean "5".
        const entry = { ...baseEntry, status: 'drawn', decimals: 0, result: { bonus: 5n } };
        renderProgress(entry, { onForget });

        const bonus = await screen.findByText(/5 GLC/);
        expect(bonus).toBeInTheDocument();

        // The Dismiss escape hatch was removed: the hub confirms the minted ticket on-chain,
        // forgets the seq, and auto-switches to Drawn — no manual dismiss needed.
        expect(screen.queryByRole('button', { name: /dismiss/i })).toBeNull();
    });

    it('settling: shows the finalizing copy, no dismiss, no reveal/retry (auto-resolves)', async () => {
        const entry = { ...baseEntry, status: 'settling' };
        renderProgress(entry, { onReveal: vi.fn(), onRetry: vi.fn(), onForget: vi.fn() });

        expect(await screen.findByText(/minting your tickets/i)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /dismiss/i })).toBeNull();
        expect(screen.queryByRole('button', { name: /manual reveal/i })).toBeNull();
        expect(screen.queryByRole('button', { name: /re-draw/i })).toBeNull();
    });
});
