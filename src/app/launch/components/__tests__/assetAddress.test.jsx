import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, fireEvent, waitFor } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'

import messages from '../../../../../messages/en.json'
import { renderWithProviders } from '../../../../../test/renderWithProviders'
import AssetAddress from '../assetAddress'

// Keep the real WagmiProvider/useChainId (renderWithProviders drives chainId via config), and
// stub only useWatchAsset so the ERC-20 "add to wallet" path can be exercised without a wallet.
const mockWatchAssetAsync = vi.fn()
vi.mock('wagmi', async (importOriginal) => {
    const actual = await importOriginal()
    return { ...actual, useWatchAsset: () => ({ watchAssetAsync: mockWatchAssetAsync }) }
})

const ADDR = '0x1234567890abcDEF1234567890AbCdef12345678'
const SHORT = '0x1234...5678'

function renderBar(props = {}, { chainId = 421614 } = {}) {
    return renderWithProviders(
        <NextIntlClientProvider locale="en" messages={messages}>
            <AssetAddress {...props} />
        </NextIntlClientProvider>,
        { chainId },
    )
}

describe('AssetAddress — asset address bar', () => {
    beforeEach(() => {
        mockWatchAssetAsync.mockReset().mockResolvedValue(undefined)
        // jsdom has no clipboard by default; install a spy-able one.
        Object.defineProperty(navigator, 'clipboard', {
            value: { writeText: vi.fn().mockResolvedValue(undefined) },
            configurable: true,
        })
    })

    it('renders nothing when address is falsy', () => {
        renderBar({ address: '' })
        expect(screen.queryByTestId('asset-address')).toBeNull()
    })

    it('shows the shortened address and a label', () => {
        renderBar({ address: ADDR, label: 'Card NFT' })
        expect(screen.getByTestId('asset-address-value')).toHaveTextContent(SHORT)
        expect(screen.getByText('Card NFT')).toBeInTheDocument()
    })

    it('copies the FULL address to the clipboard', async () => {
        renderBar({ address: ADDR })
        fireEvent.click(screen.getByTestId('asset-address-copy'))
        await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(ADDR))
    })

    it('links to the block explorer on a chain that has one (arbitrumSepolia)', () => {
        renderBar({ address: ADDR }, { chainId: 421614 })
        const link = screen.getByTestId('asset-address-explorer')
        expect(link).toHaveAttribute('href', `https://sepolia.arbiscan.io/address/${ADDR}`)
    })

    it('hides the explorer link on the local chain (31337, no explorer)', () => {
        renderBar({ address: ADDR }, { chainId: 31337 })
        expect(screen.queryByTestId('asset-address-explorer')).toBeNull()
    })

    it('shows no "add to wallet" button when watch is omitted (NFT case)', () => {
        renderBar({ address: ADDR, label: 'Card NFT' })
        expect(screen.queryByTestId('asset-address-add')).toBeNull()
    })

    it('shows the fox "add to wallet" button when watch is supplied and imports the ERC-20', async () => {
        renderBar({
            address: ADDR,
            label: 'GLC',
            watch: { symbol: 'GLC', decimals: 18, image: '/logo-coin.svg' },
        })
        const addBtn = screen.getByTestId('asset-address-add')
        expect(addBtn).toHaveTextContent('Add GLC to Wallet')

        fireEvent.click(addBtn)
        await waitFor(() => expect(mockWatchAssetAsync).toHaveBeenCalledTimes(1))
        const arg = mockWatchAssetAsync.mock.calls[0][0]
        expect(arg.type).toBe('ERC20')
        expect(arg.options.address).toBe(ADDR)
        expect(arg.options.symbol).toBe('GLC')
        expect(arg.options.decimals).toBe(18)
        expect(arg.options.image).toMatch(/\/logo-coin\.svg$/)
    })
})
