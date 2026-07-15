// E2E (lottery #2): buy tickets (no draw) via a channel across the payment matrix, asserting
// EXACT profit splits. Buyer is the independent account #1 (isolated from owner's channel/vault
// income). One buy per {GLC,USDC}×{approve,permit} combo (#4). Each 1-combination ticket has
// amount=1 → amountByCoin=1e18, so per buy:
//   channel  += 50‰ = 5e16   (simple %, always exact — the misunit guard)
//   vault    += 50‰ = 5e16
//   buyer pays EXACTLY 1e18 GLC  or  1e6 USDC (6-dec)
//   investor 680‰ splits across positions + contractPool → conservation: cpΔ + ΣaccruedΔ == 9e17
// Depends on 00 (alive positions) + 01 (a registered channel, owned by #0).
import { test, expect, addresses, TEST_ACCOUNT_2 } from './fixtures/wallet.js'
import { TEST_PRIVATE_KEY_2 } from './setup/chain.js'
import { connectWallet } from './helpers/connect.js'
import { setPermit, setDrawImmediately, selectCoinLottery } from './helpers/pay.js'
import { channelIdOf } from './helpers/channel.js'
import {
  readChannelAccrued, readVaultAssets, readContractPool,
  readPositionsByOwner, readPositionBenefit, glcBalance, usdcBalance,
  setAllowance, approveSpender,
} from './helpers/onchain.js'

test.use({ account: TEST_ACCOUNT_2 }) // buyer = anvil #1

const E18 = 10n ** 18n
const E6 = 10n ** 6n
const CASES = [
  { coin: 'GLC', permit: false },
  { coin: 'GLC', permit: true },
  { coin: 'USDC', permit: false },
  { coin: 'USDC', permit: true },
]

async function sumAccrued(owner) {
  const { ids } = await readPositionsByOwner(owner)
  let s = 0n
  for (const id of ids) s += await readPositionBenefit(id)
  return s
}

test('buy (no draw) across the pay matrix — channel/vault/buyer splits exact', async ({ page }) => {
  const buyer = TEST_ACCOUNT_2
  const chnId = await channelIdOf(addresses.testAccount) // channel owned by #0
  expect(chnId).toBeGreaterThan(0n)

  for (const c of CASES) {
    const ch0 = await readChannelAccrued(chnId)
    const va0 = await readVaultAssets()
    const cp0 = await readContractPool()
    const acc0 = await sumAccrued(addresses.testAccount)
    const glc0 = await glcBalance(buyer)
    const usdc0 = await usdcBalance(buyer)

    // Re-arm the pay branch: zero this coin's allowance so BOTH the approve and the permit combo
    // genuinely run their branch (the toggle is gated on allowance<balance, and the shared+serial
    // chain would otherwise leave a full standing allowance → the permit combo silently degrades to
    // the direct-transfer path). Do it BEFORE the fresh nav so the panel reads 0 on load.
    await setAllowance(c.coin, TEST_PRIVATE_KEY_2, approveSpender(c.coin, 'lottery'), 0n)

    // Fresh navigation per combo resets the coin picker to "Select coin" (stable selector).
    await page.goto(`/launch/lottery/buy-ticket?chn=${chnId}`)
    await connectWallet(page)
    await expect(page.getByText(new RegExp(`#${chnId}\\b`)).first()).toBeVisible({ timeout: 20_000 })

    // Pick one combination, choose coin + auth, turn OFF draw-immediately, buy (no draw).
    await page.getByRole('button', { name: /^random$/i }).click()
    await page.getByRole('button', { name: /^confirm$/i }).click()
    await expect(page.getByText(/confirmed combinations/i)).toBeVisible()
    await selectCoinLottery(page, c.coin)
    // setPermit({required:true}) waits for the toggle (which the zeroed allowance guarantees) and
    // throws if it's absent — so a degraded combo fails loudly instead of passing on the wrong path.
    await setPermit(page, c.permit, { required: true })
    await setDrawImmediately(page, false)
    await page.getByRole('button', { name: /^buy ticket$/i }).click()

    // ---- exact splits (poll channel accrual which settles a tick after the tx) ----
    await expect.poll(() => readChannelAccrued(chnId), { timeout: 30_000 }).toBe(ch0 + 5n * 10n ** 16n)
    expect(await readVaultAssets()).toBe(va0 + 5n * 10n ** 16n)
    // ---- exact buyer spend (misunit guard) ----
    if (c.coin === 'GLC') {
      expect(await glcBalance(buyer)).toBe(glc0 - 1n * E18)
      expect(await usdcBalance(buyer)).toBe(usdc0)
    } else {
      expect(await usdcBalance(buyer)).toBe(usdc0 - 1n * E6)
      expect(await glcBalance(buyer)).toBe(glc0)
    }
    // ---- investor 680‰ conservation: contractPool Δ + Σ positions accrued Δ == 9e17 ----
    const cpD = (await readContractPool()) - cp0
    const accD = (await sumAccrued(addresses.testAccount)) - acc0
    expect(cpD + accD).toBe(9n * 10n ** 17n)
  }

  // UI presence on the surfaces.
  await page.goto('/launch/lottery/my-tickets')
  await expect(page.getByText(/ticket/i).first()).toBeVisible({ timeout: 20_000 })
})
