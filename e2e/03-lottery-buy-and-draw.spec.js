// E2E (lottery #3): the combined buy&draw UI path (issueTicketAndDraw in one tx). Buyer = #1.
// This spec owns the COMBINED-PATH coverage: (1) it routes 开奖中 → 已开奖 on the callback, and
// (2) a no-win draw on that path pays EXACTLY 0 and leaves the pools untouched.
//
// The EXACT WIN amount is covered deterministically elsewhere (03b `prize === 1·1e18` via the
// requestDraw path, and 18 `ticket-award === '1 GLC'` for the display) using engineered numbers vs
// the fixed MockEntropy seed. We do NOT re-test an exact win here: the UI ball-picker has no stable
// selectors and 1–16 collide across the blue/red grids, so a deterministic win would have to be
// UI-random-and-loop — a ~0.7%/run spurious failure with retries:0 whose prize can't be pinned. The
// combined callback still pays on a win in test (1) when the random ticket happens to win; only the
// (redundant) exact-amount assertion is delegated to 03b/18.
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

test('buy & draw — a no-win ticket pays nothing (exact 0) on the combined path', async ({ page }) => {
  const buyer = TEST_ACCOUNT_2
  // A single-group Random ticket loses ~78% of the time vs the fixed seed; loop only to guarantee a
  // loser to assert against (each iteration's assertion below is exact regardless).
  let r
  for (let i = 0; i < 12; i++) {
    r = await buyDrawReveal(page, buyer, 1) // single group → likely a loser
    if (r.prize === 0n) break
  }
  expect(r.prize).toBe(0n)      // winner got nothing extra (exact)
  expect(r.poolDrop).toBe(0n)   // pools untouched (exact)
  expect(r.debtDelta).toBe(0n)  // no shortfall recorded on a no-win
  // (Ticket-scoped display of a drawn ticket is asserted deterministically in 18-my-tickets.)
})
