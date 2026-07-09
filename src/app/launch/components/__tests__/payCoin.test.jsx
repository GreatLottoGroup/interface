import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, fireEvent, waitFor } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'

import messages from '../../../../../messages/en.json'
import { renderWithProviders, renderHookWithProviders } from '../../../../../test/renderWithProviders'
import { PayCoin } from '../payCoin'
import useAddress from '@/launch/hooks/address'

const E18 = 10n ** 18n

// Mock the ERC-20 read/write hook so PayCoin's balance/allowance display + increase-allowance
// button can be exercised without a live chain. Each fn is a vi.fn() reset per test.
const mockGetAllowance = vi.fn()
const mockGetBalance = vi.fn()
const mockIncreaseAllowance = vi.fn()
vi.mock('@/launch/hooks/coin', () => ({
    default: () => ({
        getAllowance: mockGetAllowance,
        getBalance: mockGetBalance,
        increaseAllowance: mockIncreaseAllowance,
        isLoading: false,
        isPending: false,
    }),
}))

// Render PayCoin as a CONTROLLED component: the caller owns `payCoin`, so passing a fixed object
// + a no-op setter lets us drive the display deterministically (the mount reset-effect's
// setPayCoin({}) is a no-op, so the prop we pass is what renders).
function renderPayCoin(props = {}) {
    const setPayCoin = props.setPayCoin ?? vi.fn()
    const utils = renderWithProviders(
        <NextIntlClientProvider locale="en" messages={messages}>
            <PayCoin
                payCoin={props.payCoin ?? {}}
                setPayCoin={setPayCoin}
                getSpender={props.getSpender ?? (() => '0xSpender')}
                options={props.options ?? ['GLC', 'USDC']}
                autoSelectFirst={props.autoSelectFirst ?? false}
                showPermit={props.showPermit ?? true}
            />
        </NextIntlClientProvider>,
        { chainId: 31337 },
    )
    return { setPayCoin, ...utils }
}

const glc = (over = {}) => ({
    name: 'GLC', address: '0xCoin', decimals: 18,
    balance: 100n * E18, allowance: 40n * E18, isPermit: false,
    ...over,
})

describe('PayCoin — shared pay-with panel', () => {
    beforeEach(() => {
        mockGetAllowance.mockReset().mockResolvedValue(0n)
        mockGetBalance.mockReset().mockResolvedValue(0n)
        mockIncreaseAllowance.mockReset().mockResolvedValue('0xtx')
    })

    it('empty selection shows the hint, no balance/allowance rows', () => {
        renderPayCoin({ payCoin: {} })
        expect(screen.getByText(messages.Lottery.buyTicket.pay.selectCoinHint)).toBeInTheDocument()
        expect(screen.queryByTestId('pay-balance')).toBeNull()
        expect(screen.queryByTestId('pay-allowance')).toBeNull()
    })

    it('after a coin is selected, balance + allowance are displayed', () => {
        renderPayCoin({ payCoin: glc({ balance: 100n * E18, allowance: 40n * E18 }) })
        expect(screen.getByTestId('pay-balance')).toHaveTextContent('100.00')
        expect(screen.getByTestId('pay-allowance')).toHaveTextContent('40.00')
    })

    it('the displayed allowance is clamped to the balance (min(allowance, balance))', () => {
        renderPayCoin({ payCoin: glc({ balance: 100n * E18, allowance: 200n * E18 }) })
        expect(screen.getByTestId('pay-balance')).toHaveTextContent('100.00')
        const allowance = screen.getByTestId('pay-allowance')
        expect(allowance).toHaveTextContent('100.00')
        expect(allowance).not.toHaveTextContent('200.00')
    })

    it('shows the increase-allowance button when allowance < balance and permit is off', () => {
        renderPayCoin({ payCoin: glc({ balance: 100n * E18, allowance: 40n * E18, isPermit: false }) })
        expect(screen.getByTestId('increase-allowance-btn')).toBeInTheDocument()
    })

    it('hides the increase-allowance button when permit is on', () => {
        renderPayCoin({ payCoin: glc({ balance: 100n * E18, allowance: 40n * E18, isPermit: true }) })
        expect(screen.queryByTestId('increase-allowance-btn')).toBeNull()
    })

    it('hides the increase-allowance button when allowance already covers balance', () => {
        renderPayCoin({ payCoin: glc({ balance: 100n * E18, allowance: 100n * E18, isPermit: false }) })
        expect(screen.queryByTestId('increase-allowance-btn')).toBeNull()
    })

    it('with showPermit=false: no permit toggle, but the increase button still shows on short allowance', () => {
        renderPayCoin({ showPermit: false, payCoin: glc({ balance: 100n * E18, allowance: 40n * E18 }) })
        expect(screen.queryByText(messages.Lottery.buyTicket.pay.usePermit)).toBeNull()
        expect(screen.getByTestId('increase-allowance-btn')).toBeInTheDocument()
    })

    it('clicking increase-allowance approves the FULL balance via the provided getSpender', async () => {
        const getSpender = vi.fn(() => '0xScratchPool')
        renderPayCoin({ getSpender, payCoin: glc({ balance: 100n * E18, allowance: 40n * E18 }) })
        fireEvent.click(screen.getByTestId('increase-allowance-btn'))
        await waitFor(() => expect(mockIncreaseAllowance).toHaveBeenCalledTimes(1))
        expect(getSpender).toHaveBeenCalledWith('GLC')
        // increaseAllowance(spender, fullBalance, coinAddress)
        expect(mockIncreaseAllowance).toHaveBeenCalledWith('0xScratchPool', 100n * E18, '0xCoin')
    })
})

// Folded in from the old lottery/buy-ticket payCoin test: the picker only ever offers the
// narrowed GLC + USDC set (no DAI / USDT / WETH / GLETH after the ETH-track removal). PayCoin
// defaults its options to Object.keys(useAddress().CoinList), so asserting that derivation
// guards the menu contents. (useAddress is real here; only useCoin is mocked above.)
describe('PayCoin — pay-coin options narrowed to GLC + USDC', () => {
    it('CoinList keys are exactly GLC and USDC on a configured chain', () => {
        const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
        const options = Object.keys(result.current.CoinList)
        expect([...options].sort()).toEqual(['GLC', 'USDC'])
        for (const dropped of ['DAI', 'USDT', 'WETH', 'GLETH']) {
            expect(options).not.toContain(dropped)
        }
    })
})
