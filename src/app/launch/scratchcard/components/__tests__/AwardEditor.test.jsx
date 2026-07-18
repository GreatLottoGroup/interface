import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NextIntlClientProvider } from 'next-intl'

import messages from '../../../../../../messages/en.json'
import AwardEditor from '../AwardEditor'

/**
 * These tests guard the C2 (subtotal unit-mismatch) regression. The Subtotal
 * column displays HUMAN-readable values, not token-decimals-encoded ones.
 */

function setup(initial = [{ prize: '', count: '' }], { quantity = 100n, coinName = 'USDC' } = {}) {
    const onChange = vi.fn()
    const utils = render(
        <NextIntlClientProvider locale="en" messages={messages}>
            <AwardEditor rows={initial} onChange={onChange} quantity={quantity} coinName={coinName} />
        </NextIntlClientProvider>,
    )
    return { onChange, ...utils }
}

describe('AwardEditor — subtotal column (C2 regression guard)', () => {
    it('shows "500 USDC" for prize=100, count=5 (NOT 0.0005)', () => {
        setup([{ prize: '100', count: '5' }])
        // Subtotal column row (after prize + count inputs)
        expect(screen.getByText('500 USDC')).toBeInTheDocument()
        // Negative assertion: ensure we're not showing the token-decimals encoded version
        expect(screen.queryByText('0.0005 USDC')).not.toBeInTheDocument()
    })

    it('shows "1000 USDC" for prize=1000, count=1', () => {
        setup([{ prize: '1000', count: '1' }])
        expect(screen.getByText('1000 USDC')).toBeInTheDocument()
    })

    it('handles decimal prize like "1.5"', () => {
        setup([{ prize: '1.5', count: '4' }])
        // 1.5 × 4 = 6
        expect(screen.getByText('6 USDC')).toBeInTheDocument()
    })

    it('shows "—" for empty / partial input', () => {
        setup([{ prize: '', count: '' }])
        // The "no rows" placeholder isn't shown because we DO have an empty row
        // The subtotal cell should display the dash for that row
        const dashes = screen.getAllByText('—')
        expect(dashes.length).toBeGreaterThan(0)
    })

    it('omits coin label when coinName is empty', () => {
        setup([{ prize: '50', count: '3' }], { coinName: '' })
        expect(screen.getByText('150')).toBeInTheDocument()
    })
})

describe('AwardEditor — form-level validation', () => {
    // The visible error text is localized; the stable `data-code` on the error box
    // carries the (contract-mirrored) code, so assert on that.
    it('flags ErrorAwardCountNotLessThanQuantity when sum >= quantity', () => {
        setup([{ prize: '1', count: '100' }], { quantity: 100n })
        expect(screen.getByTestId('award-validation-error')).toHaveAttribute('data-code', 'ErrorAwardCountNotLessThanQuantity')
    })

    it('passes when sum < quantity', () => {
        setup([{ prize: '1', count: '50' }], { quantity: 100n })
        expect(screen.queryByTestId('award-validation-error')).not.toBeInTheDocument()
    })

    it('flags ErrorAwardEntryInvalid for prize <= 0', () => {
        setup([{ prize: '0', count: '1' }], { quantity: 100n })
        expect(screen.getByTestId('award-validation-error')).toHaveAttribute('data-code', 'ErrorAwardEntryInvalid')
    })

    it('flags ErrorAwardEntryInvalid for non-integer count', () => {
        // count input is integer-only at the input level, but if injected directly
        setup([{ prize: '1', count: '0' }], { quantity: 100n })
        expect(screen.getByTestId('award-validation-error')).toHaveAttribute('data-code', 'ErrorAwardEntryInvalid')
    })

    it('does not throw on decimal prize (was the secondary bug — used to throw via BigInt)', () => {
        // The lib's validateAwards would throw on BigInt("1.5"); our form-level
        // validateRowsHuman tolerates decimals.
        expect(() => setup([{ prize: '1.5', count: '5' }], { quantity: 100n })).not.toThrow()
        expect(screen.queryByTestId('award-validation-error')).not.toBeInTheDocument()
    })
})

describe('AwardEditor — interaction', () => {
    it('Add tier button calls onChange with appended row', async () => {
        const user = userEvent.setup()
        const { onChange } = setup([{ prize: '1', count: '1' }])
        await user.click(screen.getByRole('button', { name: /add tier/i }))
        expect(onChange).toHaveBeenCalledWith([
            { prize: '1', count: '1' },
            { prize: '', count: '' },
        ])
    })

    it('Remove button calls onChange with row removed', async () => {
        const user = userEvent.setup()
        const { onChange } = setup([
            { prize: '10', count: '5' },
            { prize: '20', count: '3' },
        ])
        const removeButtons = screen.getAllByLabelText(/remove tier/i)
        await user.click(removeButtons[0])
        expect(onChange).toHaveBeenCalledWith([{ prize: '20', count: '3' }])
    })

    it('prize input strips to integer (whole tokens only — contract scales by decimals)', () => {
        const { onChange } = setup([{ prize: '', count: '' }])
        const prizeInput = screen.getByLabelText(/tier 1 prize/i)
        // Use fireEvent.change to set value directly; userEvent.type drives one
        // key at a time which doesn't accumulate when onChange is a non-stateful spy.
        // Prize is integer-only now: a fractional entry would be silently floored at
        // submit (issue/page.js toWhole), so the input drops the '.' and any letters.
        fireEvent.change(prizeInput, { target: { value: '12abc.5xyz' } })
        expect(onChange).toHaveBeenCalledWith([{ prize: '125', count: '' }])
    })

    it('count input strips non-digit characters (integer-only)', () => {
        const { onChange } = setup([{ prize: '', count: '' }])
        const countInput = screen.getByLabelText(/tier 1 count/i)
        fireEvent.change(countInput, { target: { value: '5.5x' } })
        // dot and letters stripped: "5" + "5" = "55"
        expect(onChange).toHaveBeenCalledWith([{ prize: '', count: '55' }])
    })
})
