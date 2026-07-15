// E2E (failure/boundary path): scratchcard issue-form client-side validation.
//
// The happy-path spec (scratchcard.spec.js) covers a successful mint→buy→draw. This
// spec covers the OTHER side the mock-based unit tests can't fully exercise: the
// validateAwards → form-error → disabled-submit wiring on the real mint-card page.
//
// Boundary under test: AwardUtils requires sum(counts) < quantity. When the issuer
// enters awards whose counts sum to ≥ quantity, the page must block submission
// (disabled button + visible error), NOT let a guaranteed-to-revert tx through.
import { test, expect } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { selectCoin } from './helpers/pay.js'

test('issue form blocks submit when sum(award counts) >= quantity', async ({ page }) => {
  await page.goto('/launch/scratchcard/mint-card')
  await connectWallet(page)

  // Minimal valid basics so the only hard error is the awards constraint.
  await page.getByPlaceholder('Lucky Star').fill('E2E Invalid Awards Card')
  // Coin selection lives in STEP 04 (a CoinPicker, not a "select coin" button); pick GLC via the
  // shared helper. A coin MUST be chosen before the awards error can surface — formError checks
  // `!payCoin.name` (errPayCoinMissing) ahead of the awards validation.
  await selectCoin(page, 'GLC')
  await page.getByPlaceholder('1.00').fill('1')

  // quantity = 10, but a single tier with count 10 → sum(counts) == quantity (not < ).
  await page.getByPlaceholder('1000', { exact: true }).fill('10')
  await page.getByLabel('Tier 1 prize').fill('1')
  await page.getByLabel('Tier 1 count').fill('10')

  // The issue button must be disabled (submitDisabled = !!formError).
  const issueBtn = page.getByRole('button', { name: /issue scratchcard/i })
  await expect(issueBtn).toBeDisabled({ timeout: 20_000 })

  // And the validateAwards message must surface. Match the DISTINCTIVE error phrase only
  // (awards.js: `sum(counts)=N must be < quantity=N`); the old `|count` alternative also matched
  // the always-present "Count" column header, so it passed even when no error rendered. The real
  // message legitimately renders twice (the AwardEditor inline hint + the formError banner), so
  // .first() avoids a strict-mode violation while still asserting the genuine error text.
  await expect(page.getByText(/must be\s*<\s*quantity/i).first()).toBeVisible({ timeout: 20_000 })

  // Fix the boundary (count 9 < quantity 10) → button re-enables.
  await page.getByLabel('Tier 1 count').fill('9')
  await expect(issueBtn).toBeEnabled({ timeout: 20_000 })
})
