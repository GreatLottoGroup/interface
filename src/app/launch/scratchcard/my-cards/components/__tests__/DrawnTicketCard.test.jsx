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
