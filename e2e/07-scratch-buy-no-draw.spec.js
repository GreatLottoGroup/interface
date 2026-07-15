// E2E (scratchcard #2): buy cards (no draw) via a channel across the payment matrix (#9), with
// EXACT splits. Buyer = #1 (isolated). One distinct card per {GLC,USDC}×{approve,permit} combo
// (each card is qty-10; buying 3 leaves room). Per buy of q=3 (price 1 → amountByCoin=3e18):
//   vault   += 50‰ = 1.5e17     (always exact)
//   channel += 50‰ = 1.5e17
//   buyer pays EXACTLY 3e18 GLC or 3e6 USDC (6-dec)
//   buyer card balance += 3 (exact)
// After buying, the card is held (my-cards) AND now appears in the buy-card explore list
// (the first buy is what adds it to the on-chain global enumeration — see 06's note).
// Depends on 01 (channel, #0) + 06 (4 mintable cards, #0).
import { test, expect, addresses, TEST_ACCOUNT_2 } from './fixtures/wallet.js'
import { TEST_PRIVATE_KEY_2 } from './setup/chain.js'
import { connectWallet } from './helpers/connect.js'
import { setPermit, selectCoin, setDrawImmediately } from './helpers/pay.js'
import { channelIdOf } from './helpers/channel.js'
import { recentCardTokenIds } from './helpers/scratchcard.js'
import { readVaultAssets, readChannelAccrued, readCardBalance, glcBalance, usdcBalance, waitFor, setAllowance, approveSpender } from './helpers/onchain.js'

test.use({ account: TEST_ACCOUNT_2 }) // buyer = #1

const E18 = 10n ** 18n
const E6 = 10n ** 6n
const QTY = 3n
const CASES = [
  { coin: 'GLC', permit: false },
  { coin: 'GLC', permit: true },
  { coin: 'USDC', permit: false },
  { coin: 'USDC', permit: true },
]

test('buy cards (no draw) across the pay matrix — vault/channel/buyer splits exact', async ({ page }) => {
  const buyer = TEST_ACCOUNT_2
  const chnId = await channelIdOf(addresses.testAccount)
  expect(chnId).toBeGreaterThan(0n)
  const cardIds = await recentCardTokenIds(4) // the 4 cards minted in 06
  expect(cardIds.length).toBeGreaterThanOrEqual(4)

  let lastBought
  for (let i = 0; i < CASES.length; i++) {
    const c = CASES[i]
    const tokenId = cardIds[i]
    lastBought = tokenId
    const va0 = await readVaultAssets()
    const ch0 = await readChannelAccrued(chnId)
    const held0 = await readCardBalance(buyer, tokenId)
    const glc0 = await glcBalance(buyer)
    const usdc0 = await usdcBalance(buyer)

    // Re-arm the pay branch (see 02) so the permit combo signs a permit rather than riding a
    // residual full approval on the shared+serial chain.
    await setAllowance(c.coin, TEST_PRIVATE_KEY_2, approveSpender(c.coin, 'scratch'), 0n)

    await page.goto(`/launch/scratchcard/card?tokenId=${tokenId}&chn=${chnId}`)
    await connectWallet(page)
    await expect(page.getByText(new RegExp(`#${chnId}\\b`)).first()).toBeVisible({ timeout: 20_000 })
    await selectCoin(page, c.coin)
    await setPermit(page, c.permit, { required: true }) // waits for the (zeroed-allowance) toggle; throws if absent
    await setDrawImmediately(page, false)
    await page.getByRole('spinbutton').first().fill(String(QTY))
    // Label carries a "× N" quantity suffix when qty > 1 (buyOnlyCta + `× ${quantity}`).
    const buyBtn = page.getByRole('button', { name: /^buy card( × \d+)?$/i })
    await expect(buyBtn).toBeEnabled({ timeout: 20_000 })
    await buyBtn.click()

    // ---- exact splits + holdings ----
    await waitFor(() => readVaultAssets(), (v) => v === va0 + 15n * 10n ** 16n, { timeoutMs: 30_000, label: 'vault split' })
    expect(await readChannelAccrued(chnId)).toBe(ch0 + 15n * 10n ** 16n)
    expect(await readCardBalance(buyer, tokenId)).toBe(held0 + QTY)
    if (c.coin === 'GLC') {
      expect(await glcBalance(buyer)).toBe(glc0 - QTY * E18)
      expect(await usdcBalance(buyer)).toBe(usdc0)
    } else {
      expect(await usdcBalance(buyer)).toBe(usdc0 - QTY * E6)
      expect(await glcBalance(buyer)).toBe(glc0)
    }
  }

  // Held (my-cards) + now discoverable in buy-card (bought → in global enumeration, #9).
  await page.goto('/launch/scratchcard/my-cards')
  await expect(page.getByText(new RegExp(`#${lastBought}\\b`)).first()).toBeVisible({ timeout: 20_000 })
  await page.goto('/launch/scratchcard/buy-card')
  await expect(page.getByText(new RegExp(`#${lastBought}\\b`)).first()).toBeVisible({ timeout: 20_000 })
})
