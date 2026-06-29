// E2E (lottery #6): investor claims accrued benefit on a position.
// Depends on 02/03 having accrued investor benefit (getAccruedBenefit > 0).
import { test, expect } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { addresses } from './fixtures/wallet.js'
import { latestPositionId } from './helpers/position.js'
import { readPositionBenefit, glcBalance, waitFor } from './helpers/onchain.js'

test('investor claims accrued benefit on a position', async ({ page }) => {
  const posId = await latestPositionId(addresses.testAccount)
  const acc0 = await readPositionBenefit(posId)
  expect(acc0).toBeGreaterThan(0n) // funded by the buys in 02/03
  const bal0 = await glcBalance(addresses.testAccount)

  await page.goto('/launch/lottery/open-position')
  await connectWallet(page)

  // Open the position card → detail.
  const card = page.getByRole('button', { name: new RegExp(`#${posId}\\b`) }).first()
  await expect(card).toBeVisible({ timeout: 20_000 })
  await card.click()

  // Accrued Benefit metric is shown and the Claim button is enabled.
  await expect(page.getByText(/accrued benefit/i).first()).toBeVisible({ timeout: 20_000 })
  const claimBtn = page.getByRole('button', { name: /claim benefit/i })
  await expect(claimBtn).toBeEnabled({ timeout: 20_000 })
  await claimBtn.click()

  // On-chain: claimable benefit decreased; GLC balance increased.
  const acc1 = await waitFor(() => readPositionBenefit(posId), (v) => v < acc0)
  expect(acc1).toBeLessThan(acc0)
  expect(await glcBalance(addresses.testAccount)).toBeGreaterThan(bal0)
})
