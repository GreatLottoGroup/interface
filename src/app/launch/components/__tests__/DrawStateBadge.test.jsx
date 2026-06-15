import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'

import DrawStateBadge from '../DrawStateBadge'

describe('DrawStateBadge', () => {
    it('renders the default label per status', () => {
        render(<DrawStateBadge status="requested" />)
        expect(screen.getByText('Requested')).toBeInTheDocument()
    })

    it('renders the recoverable status (action needed)', () => {
        render(<DrawStateBadge status="recoverable" />)
        expect(screen.getByText('Action needed')).toBeInTheDocument()
    })

    it('renders drawn', () => {
        render(<DrawStateBadge status="drawn" />)
        expect(screen.getByText('Drawn')).toBeInTheDocument()
    })

    it('falls back to unknown for an unrecognized status', () => {
        render(<DrawStateBadge status="failed-claimable" />)
        expect(screen.getByText('—')).toBeInTheDocument()
    })

    it('honors a provided i18n labels map', () => {
        render(<DrawStateBadge status="recoverable" labels={{ recoverable: '需要处理' }} />)
        expect(screen.getByText('需要处理')).toBeInTheDocument()
    })
})
