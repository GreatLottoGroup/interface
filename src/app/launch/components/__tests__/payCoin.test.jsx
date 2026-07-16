import { useEffect, useState } from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, fireEvent, waitFor, renderHook, act } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { useAccount, useConnect } from 'wagmi'

import messages from '../../../../../messages/en.json'
import { renderWithProviders, renderHookWithProviders, makeWrapper } from '../../../../../test/renderWithProviders'
import { PayCoin, usePayCoin } from '../payCoin'
import PermitToggle from '../permitToggle'
import { USE_PERMIT_KEY } from '@/launch/lib/uiPrefs'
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

    it('empty selection renders nothing (no balance/allowance rows)', () => {
        renderPayCoin({ payCoin: {} })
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

    it('hides the allowance row when permit is on (approve is irrelevant on the permit path)', () => {
        renderPayCoin({ payCoin: glc({ balance: 100n * E18, allowance: 40n * E18, isPermit: true }) })
        // balance still shows; only the allowance row is suppressed under permit.
        expect(screen.getByTestId('pay-balance')).toBeInTheDocument()
        expect(screen.queryByTestId('pay-allowance')).toBeNull()
    })

    it('shows the allowance row when permit is off', () => {
        renderPayCoin({ payCoin: glc({ balance: 100n * E18, allowance: 40n * E18, isPermit: false }) })
        expect(screen.getByTestId('pay-allowance')).toBeInTheDocument()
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

// payExecute is the success/failure signal every buy/issue/deposit handler gates navigation on.
// A mined-but-reverted tx returns [txHash, 'reverted'] — the hash is truthy, so gating on it
// would report success (and navigate) on a failed buy. payExecute must downgrade 'reverted' to
// false so `if (tx)` callers stay put.
describe('usePayCoin.payExecute — reverted receipt is a failure', () => {
    // usePayCoin calls useTranslations, so it needs an intl provider on top of the wagmi providers.
    const Wagmi = makeWrapper({ chainId: 31337 })
    function wrapper({ children }) {
        return (
            <Wagmi>
                <NextIntlClientProvider locale="en" messages={messages}>{children}</NextIntlClientProvider>
            </Wagmi>
        )
    }
    // Allowance already covers the amount → payExecute calls payAction directly (no approve path).
    const payCoin = glc({ allowance: 100n * E18, balance: 100n * E18 })

    beforeEach(() => {
        mockGetAllowance.mockReset().mockResolvedValue(100n * E18)
        mockGetBalance.mockReset().mockResolvedValue(100n * E18)
        mockIncreaseAllowance.mockReset().mockResolvedValue('0xtx')
    })

    it('returns false when the write tuple reports status "reverted"', async () => {
        const { result } = renderHook(() => usePayCoin(payCoin, vi.fn()), { wrapper })
        const payAction = vi.fn().mockResolvedValue(['0xtx', 'reverted'])
        let out
        await act(async () => {
            out = await result.current.payExecute(payAction, vi.fn(), 10n * E18, { asUnits: true })
        })
        expect(payAction).toHaveBeenCalled()
        expect(out).toBe(false)
    })

    it('returns the success tuple when status is "success"', async () => {
        const { result } = renderHook(() => usePayCoin(payCoin, vi.fn()), { wrapper })
        const payAction = vi.fn().mockResolvedValue(['0xtx', 'success'])
        let out
        await act(async () => {
            out = await result.current.payExecute(payAction, vi.fn(), 10n * E18, { asUnits: true })
        })
        expect(out).toEqual(['0xtx', 'success'])
    })
})

// The "Use Permit" write half: toggling the checkbox must persist to USE_PERMIT_KEY (shared
// across every PayCoin site) AND flip payCoin.isPermit. PermitToggle shows for any permit-capable
// coin (CoinList[name].isPermit), so a GLC payCoin renders it regardless of the toggle value.
describe('PermitToggle — persists the choice to shared localStorage', () => {
    beforeEach(() => { localStorage.clear() })

    function renderToggle(payCoin) {
        const setPayCoin = vi.fn()
        renderWithProviders(
            <NextIntlClientProvider locale="en" messages={messages}>
                <PermitToggle payCoin={payCoin} setPayCoin={setPayCoin} />
            </NextIntlClientProvider>,
            { chainId: 31337 },
        )
        return { setPayCoin }
    }

    it('writes "false" and flips isPermit when toggled off', () => {
        const { setPayCoin } = renderToggle(glc({ isPermit: true }))
        fireEvent.click(screen.getByRole('checkbox'))
        expect(localStorage.getItem(USE_PERMIT_KEY)).toBe('false')
        expect(setPayCoin).toHaveBeenCalledWith(expect.objectContaining({ isPermit: false }))
    })

    it('writes "true" and flips isPermit when toggled on', () => {
        const { setPayCoin } = renderToggle(glc({ isPermit: false }))
        fireEvent.click(screen.getByRole('checkbox'))
        expect(localStorage.getItem(USE_PERMIT_KEY)).toBe('true')
        expect(setPayCoin).toHaveBeenCalledWith(expect.objectContaining({ isPermit: true }))
    })
})

// The "Use Permit" read/seed half: PayCoin.changeCoin seeds payCoin.isPermit from the stored
// pref on coin select. A connected wallet is required so the mount effect auto-selects USDC and
// runs changeCoin (the mock connector is NOT auto-connected). Radix CoinPicker is not driven —
// too flaky in jsdom without pointer polyfills — so we exercise the auto-select path instead.
describe('PayCoin — Use Permit preference seeds isPermit on coin select', () => {
    beforeEach(() => {
        localStorage.clear()
        mockGetAllowance.mockReset().mockResolvedValue(0n)
        mockGetBalance.mockReset().mockResolvedValue(0n)
        mockIncreaseAllowance.mockReset().mockResolvedValue('0xtx')
    })

    function Harness() {
        const { connect, connectors } = useConnect()
        const { isConnected } = useAccount()
        const [payCoin, setPayCoin] = useState({})
        useEffect(() => {
            if (!isConnected && connectors[0]) connect({ connector: connectors[0] })
        }, [isConnected, connect, connectors])
        return (
            <NextIntlClientProvider locale="en" messages={messages}>
                <PayCoin payCoin={payCoin} setPayCoin={setPayCoin} getSpender={() => '0xSpender'} options={['GLC', 'USDC']} />
            </NextIntlClientProvider>
        )
    }
    const renderHarness = () => renderWithProviders(<Harness />, { chainId: 31337 })

    it('seeds isPermit=true (allowance hidden, toggle checked) when the stored pref is true / unset', async () => {
        renderHarness()
        await waitFor(() => expect(screen.getByRole('checkbox')).toBeChecked())
        expect(screen.queryByTestId('pay-allowance')).toBeNull()
        expect(screen.getByTestId('pay-balance')).toBeInTheDocument()
    })

    it('seeds isPermit=false (allowance shown, toggle unchecked) when the stored pref is false', async () => {
        localStorage.setItem(USE_PERMIT_KEY, 'false')
        renderHarness()
        await waitFor(() => expect(screen.getByTestId('pay-allowance')).toBeInTheDocument())
        expect(screen.getByRole('checkbox')).not.toBeChecked()
    })
})
