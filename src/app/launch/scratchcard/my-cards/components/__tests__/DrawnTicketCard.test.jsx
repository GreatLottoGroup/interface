import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import messages from '../../../../../../../messages/en.json';
import DrawnTicketCard from '../DrawnTicketCard';

function renderCard(props) {
    return render(
        <NextIntlClientProvider locale="en" messages={messages}>
            <DrawnTicketCard {...props} />
        </NextIntlClientProvider>,
    );
}

describe('DrawnTicketCard', () => {
    it('winning ticket: shows the whole-token bonus scaled (NO dust), marked winner', () => {
        // bonus is a WHOLE-token count (5) — must render "5 GLC", never "0.000…005".
        renderCard({ ticket: { tokenId: 3n, bonus: 5n }, svgSrc: null, coinName: 'GLC', decimals: 18 });
        const award = screen.getByTestId('drawn-ticket-award');
        expect(award).toHaveTextContent('5 GLC');
        expect(award.textContent).not.toMatch(/0\.0+5/);   // no dust
        expect(screen.getByText(/winner/i)).toBeInTheDocument();
    });

    it('empty ticket: shows no-prize, marked empty', () => {
        renderCard({ ticket: { tokenId: 4n, bonus: 0n }, svgSrc: null, coinName: 'GLC', decimals: 18 });
        expect(screen.queryByTestId('drawn-ticket-award')).toBeNull();
        expect(screen.getByText(/empty/i)).toBeInTheDocument();
    });

    it('header: shows the source-card name + "card #id · ticket #id" line (aligned to the waiting card)', () => {
        const { container } = renderCard({
            ticket: { tokenId: 3n, bonus: 5n, cardTokenId: 1n, card: { name: 'Good1', tokenId: 1n } },
            svgSrc: null, coinName: 'GLC', decimals: 18,
        });
        expect(screen.getByText('Good1')).toBeInTheDocument();      // bold source-card name
        expect(container.textContent).toContain('card #1');          // source card id (localized cardShort)
        expect(container.textContent).toContain('ticket #3');        // held ticket id
    });

    it('header: falls back to "Card #<cardId>" when the source card has no name', () => {
        renderCard({
            ticket: { tokenId: 9n, bonus: 0n, cardTokenId: 4n, card: { name: '', tokenId: 4n } },
            svgSrc: null, coinName: 'GLC', decimals: 18,
        });
        expect(screen.getByText('Card #4')).toBeInTheDocument();    // explore.cardFallback, keyed off the card id
    });

    it('header: omits the "card #" segment when the ticket carries no cardTokenId', () => {
        const { container } = renderCard({
            ticket: { tokenId: 7n, bonus: 0n }, svgSrc: null, coinName: 'GLC', decimals: 18,
        });
        expect(container.textContent).toContain('ticket #7');
        expect(container.textContent).not.toContain('card #');       // no source-card id available
    });

    it('renders the NFT image path, NOT a scratch overlay (req 5)', () => {
        const { container } = renderCard({
            ticket: { tokenId: 3n, bonus: 5n },
            svgSrc: 'data:image/svg+xml;base64,PHN2Zy8+',
            coinName: 'GLC', decimals: 18,
        });
        // NftSvgImage renders the ticket-nft-image button when src is present.
        expect(screen.getByTestId('ticket-nft-image')).toBeInTheDocument();
        // The card root is a scratch-card wrapper carrying its token id.
        expect(container.querySelector('[data-testid="scratch-card"][data-token-id="3"]')).not.toBeNull();
        // No canvas / foil (ScratchOverlay) anywhere.
        expect(container.querySelector('canvas')).toBeNull();
    });
});
