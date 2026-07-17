import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import messages from '../../../../../../../messages/en.json';
import PrizeTierTable from '../PrizeTierTable';

function renderTable(jackpotPool = 123456n * 10n ** 18n) {
    return render(
        <NextIntlClientProvider locale="en" messages={messages}>
            <PrizeTierTable jackpotPool={jackpotPool} />
        </NextIntlClientProvider>,
    );
}

describe('PrizeTierTable', () => {
    it('shows the fixed win rate / return rate summary', () => {
        renderTable();
        expect(screen.getByText('22.07%')).toBeInTheDocument();
        expect(screen.getByText('52.69%')).toBeInTheDocument();
    });

    it('renders all 12 winning tiers plus the jackpot label', () => {
        const { container } = renderTable();
        expect(container.querySelectorAll('tbody tr')).toHaveLength(12);
        expect(screen.getByText(messages.Lottery.buyTicket.prizeTiers.jackpot)).toBeInTheDocument();
    });

    it('renders amounts as USD ($) chips with no decimals', () => {
        renderTable();
        // one "$" coin chip per row → at least the 12 tiers
        expect(screen.getAllByText('$').length).toBeGreaterThanOrEqual(12);
        // exact text (not a regex substring) locks the no-decimal formatting
        expect(screen.getByText('50,000')).toBeInTheDocument(); // front6 + no back = $50,000
        expect(screen.queryByText('50,000.00')).toBeNull();
    });

    it('renders the jackpot amount (whole tokens) from the live pool prop', () => {
        renderTable(123456n * 10n ** 18n);
        expect(screen.getByText('123,456')).toBeInTheDocument();
    });

    it('shows "—" for the jackpot amount when the pool is 0 / not yet loaded', () => {
        const { container } = renderTable(0n);
        // jackpot is the rarest tier → first row; prize is the 3rd cell (tier | match | prize | ...)
        const prizeCell = container.querySelector('tbody tr').querySelectorAll('td')[2];
        expect(prizeCell).toHaveTextContent('—');
    });

    it('represents the match condition with balls (a11y label, no prose)', () => {
        renderTable();
        // MatchBalls carries the match description as its aria-label; jackpot = 6 front + back
        expect(screen.getByLabelText('6 front · back matched')).toBeInTheDocument();
        expect(screen.getByLabelText('2 front · no back')).toBeInTheDocument();
    });

    it('uses a "ball ×N" multiplier instead of a row of balls', () => {
        renderTable();
        // front6 appears in the jackpot (back matched) and the $50,000 tier (no back) → ×6 twice
        expect(screen.getAllByText('×6')).toHaveLength(2);
    });

    it('renders the per-tier return-rate column', () => {
        renderTable();
        // front4 + no back contributes 5.86% of the total return (unique among displayed values)
        expect(screen.getByText('5.86%')).toBeInTheDocument();
    });

    it('renders win rate as a precise percentage (no "<0.01%", no "1 / N")', () => {
        renderTable();
        // matches the reference design: rare tiers show precise 2-sig-fig percentages
        expect(screen.getByText('0.00000067%')).toBeInTheDocument(); // jackpot
        expect(screen.getByText('0.00001%')).toBeInTheDocument();    // 6+0
        expect(screen.getByText('2.63%')).toBeInTheDocument();       // 1+1
        expect(screen.queryByText('<0.01%')).toBeNull();
        expect(screen.queryByText(/1 in/)).toBeNull();
    });
});
