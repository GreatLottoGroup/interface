import { describe, it, expect } from 'vitest'

import { renderHookWithProviders } from '../../../../../../../test/renderWithProviders'
import useAddress from '@/launch/hooks/address'
import { getCoinListByIsEth } from '@/launch/hooks/globalVars'

// PayCoin's `refreshCoinList` feeds its <CoinPicker> exactly
// `getCoinListByIsEth(false, useAddress().CoinList)`. Asserting that derivation
// is the faithful, deterministic check that the pay-coin menu only ever exposes
// the narrowed GLC + USDC set — no DAI / USDT / WETH / GLETH after C4.
describe('PayCoin — pay-coin options narrowed to GLC + USDC', () => {
    it('the picker list (getCoinListByIsEth) yields only GLC and USDC on a configured chain', () => {
        const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
        const options = getCoinListByIsEth(false, result.current.CoinList)

        expect([...options].sort()).toEqual(['GLC', 'USDC'])
        for (const dropped of ['DAI', 'USDT', 'WETH', 'GLETH']) {
            expect(options).not.toContain(dropped)
        }
    })

    it('no ETH-track coins remain, so the (removed) ETH tab list is empty', () => {
        const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
        expect(getCoinListByIsEth(true, result.current.CoinList)).toEqual([])
    })
})
