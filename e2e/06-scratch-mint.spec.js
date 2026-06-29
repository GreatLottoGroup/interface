// E2E (scratchcard #1): mint a card. qty 10, one winning tier (prize 1 × count 9) so the
// later buy-no-draw (07) / draw-held (08) specs have remaining supply and guaranteed winners.
import { test, expect } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { cardCountOf, waitForNewCard } from './helpers/scratchcard.js'

test('mint a scratch card and see it in manage-cards', async ({ page }) => {
  const before = await cardCountOf()

  await page.goto('/launch/scratchcard/mint-card')
  await connectWallet(page)

  await page.getByPlaceholder('Lucky Star').fill('E2E Lifecycle Card')
  await page.getByRole('button', { name: /select coin/i }).click()
  await page.getByRole('button', { name: /\bGLC\b/ }).click()
  await page.getByPlaceholder('1.00').fill('1')
  await page.getByPlaceholder('1000', { exact: true }).fill('10')
  await page.getByLabel('Tier 1 prize').fill('1')
  await page.getByLabel('Tier 1 count').fill('9')

  await page.getByRole('button', { name: /issue scratchcard/i }).click()
  const tokenId = await waitForNewCard(before)
  expect(await cardCountOf()).toBe(before + 1n)

  // The new card shows in manage-cards with 0 sold.
  await page.goto('/launch/scratchcard/manage-cards')
  await expect(page.getByText(new RegExp(`#${tokenId}\\b`)).first()).toBeVisible({ timeout: 20_000 })
})
