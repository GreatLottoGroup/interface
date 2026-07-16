import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

import NftSvgImage from '../NftSvgImage'

const SRC = 'data:image/svg+xml;base64,PHN2Zy8+' // <svg/>

describe('NftSvgImage', () => {
    it('renders a placeholder (no image button) when neither src nor fetchSvg is given', () => {
        render(<NftSvgImage />)
        expect(screen.queryByTestId('ticket-nft-image')).toBeNull()
    })

    it('renders the image button with the given src', () => {
        render(<NftSvgImage src={SRC} alt="Ticket #1" />)
        const btn = screen.getByTestId('ticket-nft-image')
        expect(btn.querySelector('img')).toHaveAttribute('src', SRC)
    })

    it('self-fetches via fetchSvg and renders the encoded data URI', async () => {
        const fetchSvg = vi.fn().mockResolvedValue('<svg/>')
        render(<NftSvgImage fetchSvg={fetchSvg} />)
        await waitFor(() => {
            const img = screen.getByTestId('ticket-nft-image').querySelector('img')
            expect(img.getAttribute('src')).toBe(SRC)
        })
        expect(fetchSvg).toHaveBeenCalledTimes(1)
    })

    it('stays placeholder when fetchSvg resolves null (guards the != null check)', async () => {
        // Meaningful (not tautological): the success test proves a non-null resolve DOES render an
        // <img>; here a null resolve must NOT — so this exercises the `if (bytes != null)` guard.
        const fetchSvg = vi.fn().mockResolvedValue(null)
        render(<NftSvgImage fetchSvg={fetchSvg} />)
        await waitFor(() => expect(fetchSvg).toHaveBeenCalled())
        await Promise.resolve() // flush the resolved microtask
        expect(screen.queryByTestId('ticket-nft-image')).toBeNull()
    })

    it('keeps the placeholder and does not throw when fetchSvg rejects', async () => {
        const fetchSvg = vi.fn().mockRejectedValue(new Error('rpc down'))
        render(<NftSvgImage fetchSvg={fetchSvg} />)
        // Await the rejection actually settling (a missing try/catch would surface as an unhandled
        // rejection here), then assert the placeholder held.
        await waitFor(() => expect(fetchSvg).toHaveBeenCalled())
        await Promise.resolve()
        expect(screen.queryByTestId('ticket-nft-image')).toBeNull()
    })

    it('opens the lightbox on click and closes on Escape', () => {
        render(<NftSvgImage src={SRC} />)
        expect(screen.queryByTestId('nft-lightbox')).toBeNull()
        fireEvent.click(screen.getByTestId('ticket-nft-image'))
        expect(screen.getByTestId('nft-lightbox')).toBeInTheDocument()
        fireEvent.keyDown(document, { key: 'Escape' })
        expect(screen.queryByTestId('nft-lightbox')).toBeNull()
    })

    it('closes the lightbox on backdrop and close-button click', () => {
        render(<NftSvgImage src={SRC} />)
        fireEvent.click(screen.getByTestId('ticket-nft-image'))
        fireEvent.click(screen.getByTestId('nft-lightbox-close'))
        expect(screen.queryByTestId('nft-lightbox')).toBeNull()
        // backdrop
        fireEvent.click(screen.getByTestId('ticket-nft-image'))
        fireEvent.click(screen.getByTestId('nft-lightbox-backdrop'))
        expect(screen.queryByTestId('nft-lightbox')).toBeNull()
    })

    it('opens and closes the lightbox without bubbling clicks to a clickable ancestor', () => {
        // On the buy-card grid the image button is nested inside a whole-card <Link> (an <a>). Neither
        // the image click (open) nor the backdrop/close clicks may reach the ancestor's onClick — the
        // latter bubble through the React *tree* out of the portal, so a naive close would navigate.
        const parentClick = vi.fn()
        render(
            // eslint-disable-next-line jsx-a11y/anchor-is-valid
            <a href="/detail" onClick={parentClick}>
                <NftSvgImage src={SRC} />
            </a>,
        )
        // open
        fireEvent.click(screen.getByTestId('ticket-nft-image'))
        expect(screen.getByTestId('nft-lightbox')).toBeInTheDocument()
        // close via the × button
        fireEvent.click(screen.getByTestId('nft-lightbox-close'))
        expect(screen.queryByTestId('nft-lightbox')).toBeNull()
        // close via the backdrop
        fireEvent.click(screen.getByTestId('ticket-nft-image'))
        fireEvent.click(screen.getByTestId('nft-lightbox-backdrop'))
        expect(screen.queryByTestId('nft-lightbox')).toBeNull()
        // ...and the ancestor never navigated through any of it
        expect(parentClick).not.toHaveBeenCalled()
    })
})
