import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'

import messages from '../../../../../../../messages/en.json'
import TicketCard from '../TicketCard'

const E18 = 10n ** 18n

function renderCard(props) {
    const onRequestDraw = vi.fn()
    const onReveal = vi.fn()
    const onRetry = vi.fn()
    const onClaimDebt = vi.fn()
    const utils = render(
        <NextIntlClientProvider locale="en" messages={messages}>
            <TicketCard
                onRequestDraw={onRequestDraw}
                onReveal={onReveal}
                onRetry={onRetry}
                onClaimDebt={onClaimDebt}
                {...props}
            />
        </NextIntlClientProvider>,
    )
    return { onRequestDraw, onReveal, onRetry, onClaimDebt, ...utils }
}

const baseTicket = (over = {}) => ({
    tokenId: 7n, multiple: 2, count: 3,
    drawState: 0, drawNumber: [0, 0, 0, 0, 0, 0, 0],
    normalAward: 0n, topBonusAmount: 0n,
    ...over,
})

describe('TicketCard', () => {
    it('pending: shows the draw button, no drawn block; fires onRequestDraw', () => {
        const { onRequestDraw } = renderCard({ ticket: baseTicket({ drawState: 0 }), watchEntry: null })
        expect(screen.getByTestId('ticket-status')).toHaveTextContent('Waiting')
        expect(screen.queryByTestId('ticket-drawn-numbers')).toBeNull()
        expect(screen.queryByTestId('ticket-award')).toBeNull()
        fireEvent.click(screen.getByTestId('ticket-action-draw'))
        expect(onRequestDraw).toHaveBeenCalledWith(7n)
    })

    it('pending + busy: draw button disabled', () => {
        renderCard({ ticket: baseTicket({ drawState: 0 }), watchEntry: null, busy: true })
        expect(screen.getByTestId('ticket-action-draw')).toBeDisabled()
    })

    it('drawing/requested: waiting indicator, no reveal/retry', () => {
        renderCard({ ticket: baseTicket({ drawState: 1 }), watchEntry: { status: 'requested' } })
        expect(screen.getByTestId('ticket-status')).toHaveTextContent('Drawing')
        expect(screen.queryByTestId('ticket-action-reveal')).toBeNull()
        expect(screen.queryByTestId('ticket-action-retry')).toBeNull()
    })

    it('drawing/recoverable: reveal + retry (with confirm) fire callbacks', () => {
        const entry = { status: 'recoverable', seq: '42' }
        const { onReveal, onRetry } = renderCard({ ticket: baseTicket({ drawState: 1 }), watchEntry: entry })
        fireEvent.click(screen.getByTestId('ticket-action-reveal'))
        expect(onReveal).toHaveBeenCalledWith(entry)
        // retry is two-step: open confirm, then confirm
        fireEvent.click(screen.getByTestId('ticket-action-retry'))
        fireEvent.click(screen.getByTestId('ticket-action-retry-confirm'))
        expect(onRetry).toHaveBeenCalledWith(entry)
    })

    it('drawn winner: exact whole-GLC amounts and per-ball drawn numbers', () => {
        renderCard({
            ticket: baseTicket({
                drawState: 2, drawNumber: [3, 7, 14, 22, 31, 40, 9],
                normalAward: 1n * E18, topBonusAmount: 5n * E18,
            }),
            watchEntry: null,
        })
        expect(screen.getByTestId('ticket-status')).toHaveTextContent('Drawn')
        expect(screen.getByTestId('ticket-award')).toHaveTextContent('1 GLC')
        expect(screen.getByTestId('ticket-top-bonus')).toHaveTextContent('5 GLC')
        const balls = within(screen.getByTestId('ticket-drawn-numbers')).getAllByTestId('drawn-ball')
        expect(balls.map((b) => b.textContent)).toEqual(['3', '7', '14', '22', '31', '40', '9'])
    })

    it('drawn loser: no award/top-bonus elements', () => {
        renderCard({ ticket: baseTicket({ drawState: 2, normalAward: 0n, topBonusAmount: 0n }), watchEntry: null })
        expect(screen.queryByTestId('ticket-award')).toBeNull()
        expect(screen.queryByTestId('ticket-top-bonus')).toBeNull()
    })

    it('drawn + debt: exact debt string + claim button fires onClaimDebt', () => {
        const { onClaimDebt } = renderCard({
            ticket: baseTicket({ drawState: 2, normalAward: 1n * E18 }),
            watchEntry: null,
            debt: E18 / 10n, // 0.1 GLC
        })
        expect(screen.getByTestId('ticket-debt')).toHaveTextContent('0.1 GLC')
        fireEvent.click(screen.getByTestId('ticket-action-claim-debt'))
        expect(onClaimDebt).toHaveBeenCalledWith(7n)
    })

    it('double-lag guard: drawState None but watch requested → drawing, no draw button', () => {
        renderCard({ ticket: baseTicket({ drawState: 0 }), watchEntry: { status: 'requested' } })
        expect(screen.getByTestId('ticket-status')).toHaveTextContent('Drawing')
        expect(screen.queryByTestId('ticket-action-draw')).toBeNull()
    })
})
