// E2E (lottery #5): investor claim + exit (redeem), EXACT amounts, multi-position (#6, #13).
// After 02/03, #0's positions have accrued benefit and (possibly reduced) poolRemaining.
//   claim(A):  GLC += accrued_A ; accrued_A → 0 ; A stays alive
//   redeem(B): GLC += poolRemaining_B + accrued_B (contract returns their sum) ; B burned
//   position C is left untouched (principal + poolRemaining unchanged) — isolation across positions
import { test, expect, addresses } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import {
  readPositionsByOwner, readPosition, readPositionBenefit, glcBalance, waitFor,
} from './helpers/onchain.js'

test('investor claims benefit and exits a position with exact payouts', async ({ page }) => {
  const acct = addresses.testAccount
  const { ids } = await readPositionsByOwner(acct)
  expect(ids.length).toBeGreaterThanOrEqual(3) // 00 opened 4
  const [claimId, redeemId, keepId] = ids

  await page.goto('/launch/lottery/open-position')
  await connectWallet(page)

  // ---- claim benefit on `claimId` ----
  const acc0 = await readPositionBenefit(claimId)
  expect(acc0).toBeGreaterThan(0n) // accrued from 02/03
  const bal0 = await glcBalance(acct)

  await page.getByRole('button', { name: new RegExp(`#${claimId}\\b`) }).first().click()
  await expect(page.getByText(/accrued benefit/i).first()).toBeVisible({ timeout: 20_000 })
  await page.getByRole('button', { name: /claim benefit/i }).click()

  await waitFor(() => readPositionBenefit(claimId), (v) => v === 0n, { timeoutMs: 30_000, label: 'claim' })
  expect(await glcBalance(acct)).toBe(bal0 + acc0) // exact 1:1 payout
  expect((await readPosition(claimId)).alive).toBe(true) // claim does not close

  // Page-display (D.5 / A.8): the detail refreshes to accrued=0, so the Claim button disables
  // (disabled = accruedBenefit<=0) — the UI reflects the drained accrual, not a stale value.
  await expect(page.getByRole('button', { name: /claim benefit/i })).toBeDisabled({ timeout: 20_000 })

  // ---- exit (redeem) `redeemId` — contract returns poolRemaining + accrued ----
  const keepBefore = await readPosition(keepId)
  const posB = await readPosition(redeemId)
  const accB = await readPositionBenefit(redeemId)
  const expectedReturn = posB.poolRemaining + accB
  const bal1 = await glcBalance(acct)

  await page.reload()
  await connectWallet(page)
  await page.getByRole('button', { name: new RegExp(`#${redeemId}\\b`) }).first().click()
  await expect(page.getByRole('button', { name: /redeem/i })).toBeVisible({ timeout: 20_000 })
  await page.getByRole('button', { name: /redeem/i }).click()

  await waitFor(() => readPosition(redeemId).then((p) => p.alive), (alive) => alive === false, { timeoutMs: 30_000, label: 'redeem' })
  expect(await glcBalance(acct)).toBe(bal1 + expectedReturn) // exact poolRemaining + accrued

  // ---- isolation: the kept position is untouched ----
  const keepAfter = await readPosition(keepId)
  expect(keepAfter.principal).toBe(keepBefore.principal)
  expect(keepAfter.poolRemaining).toBe(keepBefore.poolRemaining)
  expect(keepAfter.alive).toBe(true)
})
