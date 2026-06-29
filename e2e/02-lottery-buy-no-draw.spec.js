// E2E (lottery #3, the cross-surface profit test): buy a ticket WITHOUT drawing, attributed
// to a channel via ?chn=<id>. Profit splits happen at BUY time (GreatLottoCore PrizePool._collect):
// 50‰ → channel, 50‰ → SalesVault, 680‰ → alive investor positions. We snapshot all three
// on-chain before the buy and assert each strictly increased, then confirm UI surfaces show it.
//
// Depends on 00 (an alive position) + 01 (a registered channel).
import { test, expect } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { addresses } from './fixtures/wallet.js'
import { channelIdOf } from './helpers/channel.js'
import { latestPositionId } from './helpers/position.js'
import {
  readChannelAccrued, readVaultAssets, readPositionBenefit, waitFor,
} from './helpers/onchain.js'

test('buy a ticket (no draw) via a channel; channel + vault + position profit all accrue', async ({ page }) => {
  const chnId = await channelIdOf(addresses.testAccount)
  const posId = await latestPositionId(addresses.testAccount)
  expect(chnId).toBeGreaterThan(0n)

  // Pre-buy on-chain snapshot.
  const ch0 = await readChannelAccrued(chnId)
  const va0 = await readVaultAssets()
  const pb0 = await readPositionBenefit(posId)

  await page.goto(`/launch/lottery/buy-ticket?chn=${chnId}`)
  await connectWallet(page)

  // Channel attribution chip renders (proves ?chn wired).
  await expect(page.getByText(new RegExp(`#${chnId}\\b`)).first()).toBeVisible({ timeout: 20_000 })

  // Pick a combination, pay GLC, turn OFF draw-immediately, then issue (buy only).
  await page.getByRole('button', { name: /^random$/i }).click()
  await page.getByRole('button', { name: /^confirm$/i }).click()
  await expect(page.getByText(/confirmed combinations/i)).toBeVisible()
  await page.getByRole('button', { name: /select coin/i }).click()
  await page.getByRole('button', { name: /\bGLC\b/ }).click()
  // drawImmediately defaults ON — uncheck it for a buy-only ticket.
  await page.getByRole('checkbox').uncheck()
  await page.getByRole('button', { name: /^issue ticket$/i }).click()

  // On-chain: all three meters strictly increased (poll — accrual settles a tick after the tx).
  const ch1 = await waitFor(() => readChannelAccrued(chnId), (v) => v > ch0)
  const va1 = await waitFor(() => readVaultAssets(), (v) => v > va0)
  const pb1 = await waitFor(() => readPositionBenefit(posId), (v) => v > pb0)
  expect(ch1).toBeGreaterThan(ch0)
  expect(va1).toBeGreaterThan(va0)
  expect(pb1).toBeGreaterThan(pb0)

  // UI presence on each surface.
  await page.goto('/launch/lottery/my-tickets')
  await expect(page.getByText(/ticket/i).first()).toBeVisible({ timeout: 20_000 })

  await page.goto('/launch/channel')
  await connectWallet(page)
  await expect(page.getByText(/pending earnings/i).first()).toBeVisible({ timeout: 20_000 })

  await page.goto('/launch/vault')
  await expect(page.getByText(/total assets/i).first()).toBeVisible({ timeout: 20_000 })
})
