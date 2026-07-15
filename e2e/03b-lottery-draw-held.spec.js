// E2E (#4, "单独给卡片进行开奖"): the SEPARATE draw path — issue a ticket WITHOUT drawing, then
// draw it on its own (requestDraw), covering no-win and win with EXACT amounts. Setup is
// viem-orchestrated with numbers engineered against the fixed MockEntropy seed (deterministic; the
// UI "draw the first of many accumulated held tickets" is too state-dependent across the shared
// chain — the UI requestDraw click is covered by 16's Re-draw). Buyer = #1; needs pool funds from
// 00's positions, so this runs after the lottery chain.
import { test, expect, TEST_ACCOUNT_2 } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { revealSeq } from './helpers/mockReveal.js'
import { twoFrontWinNumbers, losingNumbers, issueLottoTicketViem, requestDrawViem } from './helpers/lotto.js'
import { glcBalance, readContractPool, readTotalPoolRemaining, readTotalDebt } from './helpers/onchain.js'

test.use({ account: TEST_ACCOUNT_2 })

const E18 = 10n ** 18n
// Scope UI assertions to THIS spec's ticket (the chain is shared/accumulated) — mirrors 18.
const card = (page, tokenId) => page.locator(`[data-testid="ticket-card"][data-token-id="${tokenId}"]`)

// Issue `numbers` (viem), read the post-buy baseline + pools, requestDraw + reveal, and return the
// new tokenId, the prize (payout over the reveal), the pool decrease, the debt delta, the buy cost.
async function issueThenDraw(numbers) {
  const buyer = TEST_ACCOUNT_2
  const g0 = await glcBalance(buyer)
  const tokenId = await issueLottoTicketViem(numbers)
  const b1 = await glcBalance(buyer) // after the 1-GLC buy, before the reveal
  const cp0 = await readContractPool(), pr0 = await readTotalPoolRemaining(), d0 = await readTotalDebt()
  const seq = await requestDrawViem(tokenId)
  await revealSeq({ flow: 'lottery', seq })
  const prize = (await glcBalance(buyer)) - b1
  const poolDrop = (cp0 - await readContractPool()) + (pr0 - await readTotalPoolRemaining())
  const debtDelta = (await readTotalDebt()) - d0
  return { tokenId, prize, poolDrop, debtDelta, buyCost: g0 - b1 }
}

test('separate draw (requestDraw) — a no-win held ticket pays nothing', async ({ page }) => {
  const r = await issueThenDraw(losingNumbers()) // 0 front / 0 back → no prize
  expect(r.prize).toBe(0n)
  expect(r.poolDrop).toBe(0n)     // a losing draw never touches the pools
  expect(r.buyCost).toBe(1n * E18)

  // UI: THIS ticket shows drawn with no prize (scoped by tokenId, not a page-wide /drawn/ match).
  await page.goto('/launch/lottery/my-tickets')
  await connectWallet(page)
  const c = card(page, r.tokenId)
  await expect(c).toBeVisible({ timeout: 30_000 })
  await expect(c.getByTestId('ticket-status')).toHaveText('Drawn')
  await expect(c.getByTestId('ticket-award')).toHaveCount(0)
})

test('separate draw (requestDraw) — a winning held ticket pays an exact whole-GLC prize', async ({ page }) => {
  const r = await issueThenDraw(twoFrontWinNumbers()) // 2 front / 0 back → exactly 1 GLC
  expect(r.prize).toBe(1n * E18)   // deterministic 2-front tier
  expect(r.poolDrop).toBe(r.prize) // paid from contractPool + position pools
  expect(r.debtDelta).toBe(0n)     // solvent (00 positions) → no debt
  expect(r.buyCost).toBe(1n * E18)

  // UI: THIS ticket shows drawn with the exact whole-GLC award (== chain, no dust).
  await page.goto('/launch/lottery/my-tickets')
  await connectWallet(page)
  const c = card(page, r.tokenId)
  await expect(c).toBeVisible({ timeout: 30_000 })
  await expect(c.getByTestId('ticket-status')).toHaveText('Drawn')
  await expect(c.getByTestId('ticket-award')).toHaveText('1 GLC')
})
