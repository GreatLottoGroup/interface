import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'

import { groupThousands, coinShow, address } from '../coinShow'

describe('groupThousands', () => {
    it('groups the integer part of plain integers', () => {
        expect(groupThousands('1000')).toBe('1,000')
        expect(groupThousands('1234567')).toBe('1,234,567')
        expect(groupThousands('100')).toBe('100')
        expect(groupThousands('0')).toBe('0')
    })

    it('preserves the fractional part while grouping the integer part', () => {
        expect(groupThousands('1234.56')).toBe('1,234.56')
        expect(groupThousands('1234567.891234')).toBe('1,234,567.891234')
        expect(groupThousands('12.5')).toBe('12.5')
    })

    it('keeps the sign', () => {
        expect(groupThousands('-1234.5')).toBe('-1,234.5')
    })

    it('leaves non-numeric strings untouched', () => {
        expect(groupThousands('0x1234...5678')).toBe('0x1234...5678')
        expect(groupThousands('—')).toBe('—')
        expect(groupThousands(undefined)).toBe(undefined)
    })
})

describe('coinShow rendering with thousands separators', () => {
    it('renders a grouped GLC amount (whole-token value passed as already-formatted)', () => {
        // isFormat=true → value used as-is, then fixed=2 (glc default) → toFixed → grouped
        const { container } = render(coinShow('GLC', '1234567', true))
        expect(container.textContent).toContain('1,234,567.00')
    })

    it('does not corrupt a shortened address', () => {
        const { container } = render(address('0x1234567890abcdef1234567890abcdef12345678'))
        expect(container.textContent).toContain('0x1234...5678')
    })

    it('renders 0.00 (not NaN) for a not-yet-loaded balance', () => {
        // WALLET BALANCES reads balances async; before they resolve the value is undefined.
        // Number(undefined).toFixed(2) used to render "NaN GLC" — must be "0.00" now.
        for (const coin of ['GLC', 'USDC']) {
            const { container } = render(coinShow(coin, undefined))
            expect(container.textContent).not.toContain('NaN')
            expect(container.textContent).toContain('0.00')
        }
    })
})
