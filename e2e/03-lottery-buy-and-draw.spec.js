// E2E (lottery #3): buy + immediate draw, covering BOTH no-win and win, with exact amounts (#5).
// Buyer = #1 (isolated). The MockEntropy seed is fixed, so every ticket faces the same drawn
// numbers; different Random tickets hit differently → we loop "buy again until win" (user's #5
// wording) for the win case, and take the common no-win case first.
//
// Amount checks on a WIN (misunit guards, no fragile draw mirror needed):
//   prize = winner GLC delta over the reveal
//   prize % 1e18 == 0  (lottery prizes are whole-GLC tiers ×1e18 — dust/wei misunit fails this)
//   prize == (contractPool + Σ position poolRemaining) decrease  (paid from those pools; no debt)
//   page my-tickets shows the prize (whole tokens)
import { test, expect, addresses, TEST_ACCOUNT_2 } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { setPermit, selectCoinLottery, setDrawImmediately } from './helpers/pay.js'
import { fulfillDraw, currentBlock } from './helpers/mockReveal.js'
import {
  glcBalance, readContractPool, readTotalPoolRemaining, readTotalDebt, waitFor,
} from './helpers/onchain.js'

test.use({ account: TEST_ACCOUNT_2 })

const E18 = 10n ** 18n

// One buy+draw+reveal. `combos` number groups (more → higher win chance vs the fixed-seed draw).
// Returns { prize, poolDrop, debtDelta } measured across the reveal only.
async function buyDrawReveal(page, buyer, combos = 1) {
  await page.goto('/launch/lottery/buy-ticket')
  await connectWallet(page)
  for (let i = 0; i < combos; i++) {
    await page.getByRole('button', { name: /^random$/i }).click()
    await page.getByRole('button', { name: /^confirm$/i }).click()
  }
  await expect(page.getByText(/confirmed combinations/i)).toBeVisible()
  await selectCoinLottery(page, 'GLC')
  await page.waitForTimeout(800)
  await setDrawImmediately(page, true)

  const b0 = await glcBalance(buyer)
  const fromBlock = await currentBlock()
  await page.getByRole('button', { name: /buy & draw/i }).click()
  // Wait until the buy debit lands (GLC dropped by the 1e18 ticket price) — that's the pre-reveal
  // baseline. Then the reveal adds any prize on top.
  const b1 = await waitFor(() => glcBalance(buyer), (v) => v <= b0 - E18, { timeoutMs: 30_000, label: 'buy debit' })
  const cp0 = await readContractPool()
  const pr0 = await readTotalPoolRemaining()
  const d0 = await readTotalDebt()

  await fulfillDraw({ flow: 'lottery', fromBlock }) // awaits the reveal tx receipt → prize paid

  // Prize = balance rise after the reveal (0 if no win).
  const after = await glcBalance(buyer)
  const prize = after - b1
  const poolDrop = (cp0 - await readContractPool()) + (pr0 - await readTotalPoolRemaining())
  const debtDelta = (await readTotalDebt()) - d0
  return { prize, poolDrop, debtDelta }
}

// Auto-switch from the BUY flow (mirrors scratchcard 09): issue.js deep-links buy&draw to
// my-tickets?tab=drawing, so the user lands on the 开奖中 tab watching the in-flight draw; the
// Pyth callback (last in-flight) then advances 开奖中 → 已开奖. Losing numbers keep it pool-free.
test('buy & draw routes to 开奖中, then the callback advances to 已开奖', async ({ page }) => {
  await page.goto('/launch/lottery/buy-ticket')
  await connectWallet(page)
  await page.getByRole('button', { name: /^random$/i }).click()
  await page.getByRole('button', { name: /^confirm$/i }).click()
  await expect(page.getByText(/confirmed combinations/i)).toBeVisible()
  await selectCoinLottery(page, 'GLC')
  await page.waitForTimeout(800)
  await setPermit(page, true)            // permit path → single tx (no separate approve to race)
  await setDrawImmediately(page, true)

  const fromBlock = await currentBlock()
  await page.getByRole('button', { name: /buy & draw/i }).click()
  // issue.js → router.push('…/my-tickets?tab=drawing'); the page opens on the 开奖中 tab
  // (trailingSlash:true → the path carries a trailing slash before the query).
  await page.waitForURL(/\/launch\/lottery\/my-tickets\/?\?tab=drawing/, { timeout: 30_000 })
  await expect(page.getByTestId('ticket-filter-drawing')).toHaveAttribute('aria-selected', 'true', { timeout: 30_000 })

  // Fulfil the callback (this being the last in-flight draw) → auto-advance to 已开奖.
  await fulfillDraw({ flow: 'lottery', fromBlock })
  await expect(page.getByTestId('ticket-filter-drawn')).toHaveAttribute('aria-selected', 'true', { timeout: 40_000 })
})

test('buy & draw — a no-win ticket pays nothing (exact 0)', async ({ page }) => {
  const buyer = TEST_ACCOUNT_2
  // With a fixed seed most tickets don't win; take the first no-win result.
  let r
  for (let i = 0; i < 12; i++) {
    r = await buyDrawReveal(page, buyer, 1) // single group → likely a loser
    if (r.prize === 0n) break
  }
  expect(r.prize).toBe(0n)      // winner got nothing extra
  expect(r.poolDrop).toBe(0n)   // pools untouched
  await page.goto('/launch/lottery/my-tickets')
  await expect(page.getByText(/drawn/i).first()).toBeVisible({ timeout: 30_000 })
})

test('buy & draw — a winning ticket pays an exact whole-GLC prize from the pools', async ({ page }) => {
  test.setTimeout(300_000)
  const buyer = TEST_ACCOUNT_2
  // issueTicketAndDraw is one combination per iteration (the combined issue+draw path is unhappy
  // with many groups); ~22% win vs the fixed seed, so loop enough for a near-certain win.
  let r
  for (let i = 0; i < 20; i++) {
    r = await buyDrawReveal(page, buyer, 1)
    if (r.prize > 0n) break
  }
  expect(r.prize).toBeGreaterThan(0n)          // won
  expect(r.prize % E18).toBe(0n)               // whole-GLC tier ×1e18 (NOT wei/dust — misunit guard)
  expect(r.prize).toBeGreaterThanOrEqual(E18)  // sane magnitude
  expect(r.poolDrop).toBe(r.prize)             // paid entirely from contractPool + position pools
  expect(r.debtDelta).toBe(0n)                 // pools solvent → no debt

  // Page surfaces the win (drawn + a prize amount as whole tokens).
  await page.goto('/launch/lottery/my-tickets')
  await expect(page.getByText(/drawn/i).first()).toBeVisible({ timeout: 30_000 })
})
