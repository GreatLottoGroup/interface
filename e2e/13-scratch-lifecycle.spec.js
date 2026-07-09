// E2E (#12): scratchcard creator lifecycle — pause → (buy blocked) → stop (exact pool refund).
// Creator = #0. A fresh unbought 9/10 card (pool = 9e18). The lifecycle is linear Active→Paused→
// Stopped; stopCard returns the FULL remaining pool to the creator (payBonusStrict, exact):
//   after pause:  card.isPaused == true, buying is blocked
//   after stop:   creator GLC += pool0 (9e18) exactly ; pool → 0 ; card stopped
// (Creator "earnings" for scratch are paid directly at each buy — no separate withdraw — so this
// spec covers pause/stop/exit; the buy-time creator credit is exercised in 07.)
import { test, expect, addresses } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { mintCardViem } from './helpers/scratchcard.js'
import { readCardOverview, readScratchPrizePool, glcBalance, waitFor } from './helpers/onchain.js'

const E18 = 10n ** 18n

test('creator pauses then stops a card — remaining pool refunded exactly', async ({ page }) => {
  const creator = addresses.testAccount
  const tokenId = await mintCardViem({ price: 1n, quantity: 10n, awards: [[1n, 9n]] })
  expect(await readScratchPrizePool(tokenId)).toBe(9n * E18)

  await page.goto(`/launch/scratchcard/manage-cards/detail?tokenId=${tokenId}`)
  await connectWallet(page)

  // ---- pause ----
  await page.getByRole('button', { name: /pause sales/i }).click()
  await waitFor(() => readCardOverview(tokenId).then((o) => o.card.isPaused), (v) => v === true, { timeoutMs: 30_000, label: 'pause' })

  // ---- buy blocked while paused ----
  await page.goto(`/launch/scratchcard/card?tokenId=${tokenId}`)
  await connectWallet(page)
  // The buy CTAs are disabled when the card is not active (status guard).
  await expect(page.getByRole('button', { name: /buy & draw/i })).toBeDisabled({ timeout: 20_000 })

  // ---- stop & withdraw: full pool returned to creator (exact) ----
  const pool0 = await readScratchPrizePool(tokenId)
  expect(pool0).toBe(9n * E18)
  const bal0 = await glcBalance(creator)

  await page.goto(`/launch/scratchcard/manage-cards/detail?tokenId=${tokenId}`)
  await connectWallet(page)
  const stopBtn = page.getByRole('button', { name: /stop & withdraw/i })
  await expect(stopBtn).toBeEnabled({ timeout: 20_000 })
  await stopBtn.click()

  await waitFor(() => readScratchPrizePool(tokenId), (v) => v === 0n, { timeoutMs: 30_000, label: 'stop refund' })
  expect(await glcBalance(creator)).toBe(bal0 + pool0)              // exact full-pool refund
  expect((await readCardOverview(tokenId)).card.isStopped).toBe(true)
})
