import { describe, it, expect } from 'vitest'

import { renderHookWithProviders } from '../../../../../../../test/renderWithProviders'
import useAddress from '@/launch/hooks/address'

// PayCoin's `refreshCoinList` feeds its <CoinPicker> exactly
// `Object.keys(useAddress().CoinList)`. Asserting that derivation is the faithful,
// deterministic check that the pay-coin menu only ever exposes the narrowed
// GLC + USDC set — no DAI / USDT / WETH / GLETH after the ETH-track removal.
describe('PayCoin — pay-coin options narrowed to GLC + USDC', () => {
    it('the picker list (Object.keys(CoinList)) yields only GLC and USDC on a configured chain', () => {
        const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
        const options = Object.keys(result.current.CoinList)

        expect([...options].sort()).toEqual(['GLC', 'USDC'])
        for (const dropped of ['DAI', 'USDT', 'WETH', 'GLETH']) {
            expect(options).not.toContain(dropped)
        }
    })
})
