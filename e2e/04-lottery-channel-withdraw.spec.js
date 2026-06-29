// E2E (lottery #5): channel owner withdraws accrued earnings.
// Depends on 02/03 having credited the channel (pendingOf > 0).
import { test, expect } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { addresses } from './fixtures/wallet.js'
import { channelIdOf } from './helpers/channel.js'
import { readChannelPending, readChannelWithdrawn, glcBalance, waitFor } from './helpers/onchain.js'

test('channel owner withdraws pending earnings', async ({ page }) => {
  const chnId = await channelIdOf(addresses.testAccount)
  expect(chnId).toBeGreaterThan(0n)

  const pend0 = await readChannelPending(chnId)
  expect(pend0).toBeGreaterThan(0n) // funded by the channel-attributed buy in 02
  const wd0 = await readChannelWithdrawn(chnId)
  const bal0 = await glcBalance(addresses.testAccount)

  await page.goto('/launch/channel')
  await connectWallet(page)

  // Wait for the registered detail view to settle (pending metric present) before clicking,
  // so the WriteBtn we click is the loaded detail control, not a transient register render.
  await expect(page.getByText(/pending earnings/i).first()).toBeVisible({ timeout: 20_000 })
  const withdrawBtn = page.getByRole('button', { name: /withdraw earnings/i })
  await expect(withdrawBtn).toBeEnabled({ timeout: 20_000 })
  await withdrawBtn.click();
  // WriteBtn has a 3s cooldown after click; the withdraw() write + confirmation follows.

  // On-chain: pending drained, withdrawn grew by ~pend0, GLC balance up.
  const pend1 = await waitFor(() => readChannelPending(chnId), (v) => v < pend0, { timeoutMs: 30_000 })
  expect(pend1).toBeLessThan(pend0)
  expect(await readChannelWithdrawn(chnId)).toBeGreaterThan(wd0)
  expect(await glcBalance(addresses.testAccount)).toBeGreaterThan(bal0)
})
