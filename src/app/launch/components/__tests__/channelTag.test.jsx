import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'

import ChannelTag from '../channelTag'

describe('ChannelTag', () => {
    it('renders nothing when there is no attributed channel (channelId 0n)', () => {
        const { container } = render(<ChannelTag channelId={0n} channelData={{ id: 1, addr: '0x1', name: 'Acme' }} />)
        expect(container).toBeEmptyDOMElement()
        expect(screen.queryByTestId('channel-tag')).toBeNull()
    })

    it('renders nothing when channelData is null even if channelId > 0n', () => {
        const { container } = render(<ChannelTag channelId={1n} channelData={null} />)
        expect(container).toBeEmptyDOMElement()
    })

    it('renders the channel name and #id when attributed', () => {
        render(<ChannelTag channelId={1n} channelData={{ id: 1, addr: '0xabc', name: 'Acme' }} />)
        const tag = screen.getByTestId('channel-tag')
        expect(tag).toHaveTextContent('Acme')
        expect(tag).toHaveTextContent('#1')
        // full name+id available on hover / to screen readers
        expect(tag).toHaveAttribute('title', 'Acme #1')
        expect(tag).toHaveAttribute('aria-label', 'Acme #1')
    })

    it('coerces a BigInt id for display', () => {
        render(<ChannelTag channelId={7n} channelData={{ id: 7n, addr: '0xabc', name: 'Beta' }} />)
        expect(screen.getByTestId('channel-tag')).toHaveTextContent('#7')
    })
})
