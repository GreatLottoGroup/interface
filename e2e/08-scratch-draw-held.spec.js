// E2E (scratchcard #3): draw held cards (draw-later path) and verify the WIN payout is EXACT and
// the prize DISPLAY is correct (#10). Buyer = #1 holds 9/10-winning cards from 07. Drawing them:
//   payout = winner GLC delta (draw costs only the ETH entropy fee, no GLC) — must be a WHOLE-GLC
//   multiple ≥ 1e18. This is the guard for the payBonus "dust" class of bug (paying the integer
//   prize as wei would give a tiny non-1e18-multiple delta).
//   my-tickets must render the prize as a WHOLE number (e.g. "1"), NOT the wei dust string
//   "0.000000000000000001" — the E.2 display fix. (3 draws from a 9-win/1-empty card → ≥2 wins.)
import { test, expect, TEST_ACCOUNT_2 } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { fulfillDraw, currentBlock } from './helpers/mockReveal.js'
import { recentCardTokenIds } from './helpers/scratchcard.js'
import { readCardBalance, readTicketsCount, glcBalance, waitFor } from './helpers/onchain.js'

test.use({ account: TEST_ACCOUNT_2 })

const E18 = 10n ** 18n

test('draw held cards — exact whole-GLC payout + correct prize display (no dust)', async ({ page }) => {
  const buyer = TEST_ACCOUNT_2
  // Find a card the buyer holds (bought in 07).
  const ids = await recentCardTokenIds(4)
  let tokenId, held = 0n
  for (const id of ids) {
    const b = await readCardBalance(buyer, id)
    if (b > 0n) { tokenId = id; held = b; break }
  }
  expect(held).toBeGreaterThan(0n)

  const tickets0 = await readTicketsCount(buyer)
  const glc0 = await glcBalance(buyer)

  await page.goto('/launch/scratchcard/my-cards')
  await connectWallet(page)
  await expect(page.getByText(new RegExp(`#${tokenId}\\b`)).first()).toBeVisible({ timeout: 20_000 })
  const fromBlock = await currentBlock()
  await page.getByRole('button', { name: /^draw \d+/i }).first().click()
  await fulfillDraw({ flow: 'scratchcard', fromBlock })

  // Tickets minted (held consumed → tickets grew).
  const tickets1 = await waitFor(() => readTicketsCount(buyer), (v) => v > tickets0, { timeoutMs: 40_000, label: 'tickets minted' })
  expect(tickets1).toBeGreaterThan(tickets0)

  // ---- exact payout: whole-GLC multiple, ≥ 1 GLC (dust-bug guard) ----
  const payout = (await glcBalance(buyer)) - glc0
  expect(payout).toBeGreaterThanOrEqual(E18) // ≥2 of the 3 slots win → ≥ 2 GLC in practice
  expect(payout % E18).toBe(0n)              // whole GLC — NOT wei dust

  // ---- display: my-tickets shows a Winner with a whole-number prize, never the dust string ----
  await page.goto('/launch/scratchcard/my-tickets')
  await expect(page.getByText(/ticket #/i).first()).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText(/winner/i).first()).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('0.000000000000000001', { exact: false })).toHaveCount(0) // E.2 fix guard
})
