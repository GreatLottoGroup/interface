// E2E (lottery #4): channel owner (#0) withdraws accrued earnings — EXACT 1:1 conservation.
// Funded by the channel-attributed buys in 02. withdraw() drains all pending, so:
//   pending → 0 exactly ; withdrawn += pending0 ; owner GLC += pending0 (1:1, no loss)
import { formatUnits } from 'viem'
import { test, expect, addresses } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { channelIdOf } from './helpers/channel.js'
import { readChannelPending, readChannelWithdrawn, glcBalance, waitFor } from './helpers/onchain.js'

test('channel owner withdraws pending earnings (exact 1:1)', async ({ page }) => {
  const acct = addresses.testAccount
  const chnId = await channelIdOf(acct)
  expect(chnId).toBeGreaterThan(0n)

  const pend0 = await readChannelPending(chnId)
  expect(pend0).toBeGreaterThan(0n) // credited by 02's channel-attributed buys
  const wd0 = await readChannelWithdrawn(chnId)
  const bal0 = await glcBalance(acct)

  await page.goto('/launch/channel')
  await connectWallet(page)
  await expect(page.getByText(/pending earnings/i).first()).toBeVisible({ timeout: 20_000 })
  const withdrawBtn = page.getByRole('button', { name: /withdraw earnings/i })
  await expect(withdrawBtn).toBeEnabled({ timeout: 20_000 })
  await withdrawBtn.click()

  // Exact conservation: pending fully drained, withdrawn + balance each up by exactly pend0.
  await waitFor(() => readChannelPending(chnId), (v) => v === 0n, { timeoutMs: 30_000, label: 'pending drain' })
  expect(await readChannelWithdrawn(chnId)).toBe(wd0 + pend0)
  expect(await glcBalance(acct)).toBe(bal0 + pend0)

  // Page-display (D.4 / A.8): after withdraw, the channel card shows pending zeroed ("0 GLC")
  // and withdrawn reflecting the drained amount — exact whole-token strings, not wei/dust.
  await page.reload()
  await connectWallet(page)
  await expect(page.getByText(`${formatUnits(wd0 + pend0, 18)} GLC`, { exact: true }).first())
    .toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('0 GLC', { exact: true }).first()).toBeVisible({ timeout: 20_000 })
})
