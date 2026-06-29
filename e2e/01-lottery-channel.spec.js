// E2E (lottery #2): register a sales channel, see its detail, and find it in the channel
// management list. Idempotent: an address owns at most one channel, so on a reused snapshot
// the account may already be registered — in that case we skip the register click and just
// validate detail + management.
import { test, expect } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { addresses } from './fixtures/wallet.js'
import { channelIdOf } from './helpers/channel.js'

const CHANNEL_NAME = 'E2E Channel'

test('register a channel, view its detail, and see it in the management list', async ({ page }) => {
  await page.goto('/launch/channel')
  await connectWallet(page)

  const already = await channelIdOf(addresses.testAccount)

  if (already === 0n) {
    // Fresh: register via the UI.
    await page.getByText(/register a new channel/i).waitFor({ timeout: 20_000 })
    await page.getByPlaceholder(/channel name/i).fill(CHANNEL_NAME)
    await page.getByRole('button', { name: /register my channel/i }).click()
  }

  // On-chain: the account now owns a channel.
  let chnId = 0n
  for (let i = 0; i < 40 && chnId === 0n; i++) {
    chnId = await channelIdOf(addresses.testAccount)
    if (chnId === 0n) await page.waitForTimeout(500)
  }
  expect(chnId).toBeGreaterThan(0n)

  // UI detail: the registered view shows the channel id + the Withdraw Earnings control.
  await page.reload()
  await connectWallet(page)
  await expect(page.getByText(/channel id/i).first()).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText(/pending earnings/i).first()).toBeVisible()
  await expect(page.getByRole('button', { name: /withdraw earnings/i })).toBeVisible()

  // Management list (owner): the channel row is visible.
  await page.goto('/launch/management/channel')
  await expect(page.getByText(new RegExp(`#${chnId}\\b`)).first()).toBeVisible({ timeout: 20_000 })
})
