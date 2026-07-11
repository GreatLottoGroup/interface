// E2E (#21, disconnected UX): with NO wallet connected, both purchase pages must still OPEN and
// swap their payment area for a "connect wallet" call-to-action (openspec: let visitors browse
// buy pages before connecting). Uses the fixtures/disconnected.js fixture — no injected provider,
// but pinned to chain 31337 so the pages resolve this run's contracts.
//
// Also a regression guard for the hydration work: making these pages render while disconnected
// exposed SSR/client mismatches (isConnected + persisted-chain), now mounted-gated. Each test
// fails if a "Hydration failed" pageerror fires.
import { test, expect } from './fixtures/disconnected.js'
import { mintCardViem } from './helpers/scratchcard.js'

// Collect hydration pageerrors from load; asserted empty at the end of each test.
function watchHydration(page) {
  const errors = []
  page.on('pageerror', (e) => { if (/hydrat/i.test(e.message)) errors.push(e.message.split('\n')[0]) })
  return errors
}

test('lottery buy page opens disconnected and shows a connect CTA instead of the pay widget', async ({ page }) => {
  const hydrationErrors = watchHydration(page)

  await page.goto('/launch/lottery/buy-ticket')

  // The page actually OPENED (its steps render), not a connect-gated stub.
  await expect(page.getByText(/pick numbers/i).first()).toBeVisible()
  await expect(page.getByText('Pay & confirm').first()).toBeVisible()

  // STEP 03 (pay & confirm) shows the in-page connect CTA in place of the pay widget.
  const paySection = page.locator('section').filter({ hasText: 'Pay & confirm' })
  await expect(paySection.getByText('Connect your wallet to pay and buy tickets.')).toBeVisible()
  await expect(paySection.getByRole('button', { name: /connect wallet/i })).toBeVisible()

  // The payment widget is NOT rendered while disconnected.
  await expect(page.getByTestId('coin-picker')).toHaveCount(0)
  await expect(page.getByText('Pay with')).toHaveCount(0)

  expect(hydrationErrors, 'no hydration mismatch on the disconnected buy page').toEqual([])
})

test('scratchcard buy page opens disconnected and shows a connect CTA instead of the pay widget', async ({ page }) => {
  // A real active card so the detail page renders the buy area (minted on-chain, independent of
  // the UI wallet). Also guarantees the explore grid is non-empty regardless of run order.
  const tokenId = await mintCardViem({ name: 'E2E disconnected card' })

  const hydrationErrors = watchHydration(page)

  // (a) The scratchcard catalog opens while disconnected (resolves the contract, lists the card)
  // — NOT the "contract not configured" fallback.
  await page.goto('/launch/scratchcard/buy-card')
  await expect(page.getByText('Explore ScratchCards')).toBeVisible()
  await expect(page.getByText('ScratchCard contract not configured for this chain yet.')).toHaveCount(0)
  await expect(page.getByText('E2E disconnected card').first()).toBeVisible({ timeout: 30_000 })

  // (b) The card's purchase page opens and its buy panel shows the connect CTA, not the pay widget.
  await page.goto(`/launch/scratchcard/card/?tokenId=${tokenId}`)
  await expect(page.getByRole('heading', { name: 'Buy', exact: true })).toBeVisible()
  await expect(page.getByText('Connect your wallet to buy this card.')).toBeVisible()
  await expect(page.getByRole('button', { name: /connect wallet/i }).first()).toBeVisible()

  // Payment widget + buy actions are NOT rendered while disconnected.
  await expect(page.getByTestId('coin-picker')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /buy & draw/i })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /buy card/i })).toHaveCount(0)

  expect(hydrationErrors, 'no hydration mismatch on the disconnected card page').toEqual([])
})
