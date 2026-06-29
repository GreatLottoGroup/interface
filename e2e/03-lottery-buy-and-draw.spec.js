// E2E: lottery buy + draw full flow.
//   connect → pick numbers → pay with GLC → Issue & Draw → fulfill Pyth callback → /mine shows drawn.
import { test, expect } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { fulfillDraw, currentBlock } from './helpers/mockReveal.js'

test('buy a ticket and draw it to completion', async ({ page }) => {
  await page.goto('/launch/lottery/buy-ticket')
  await connectWallet(page)

  // STEP 01 — pick a valid combination (Random fills 6 blue + 1 red, then Confirm).
  await page.getByRole('button', { name: /^random$/i }).click()
  await page.getByRole('button', { name: /^confirm$/i }).click()
  await expect(page.getByText(/confirmed combinations/i)).toBeVisible()

  // STEP 03 — pay with GLC.
  await page.getByRole('button', { name: /select coin/i }).click()
  await page.getByRole('button', { name: /\bGLC\b/ }).click()
  // Draw-immediately checkbox is on by default; leave it.

  // Snapshot the chain head, then submit Issue & Draw.
  const fromBlock = await currentBlock()
  await page.getByRole('button', { name: /issue & draw/i }).click()

  // Fulfill the Pyth callback for the request the UI just emitted.
  await fulfillDraw({ flow: 'lottery', fromBlock })

  // /mine should surface the ticket as drawn (drawn numbers + state badge).
  await page.goto('/launch/lottery/my-tickets')
  await expect(page.getByText(/drawn/i).first()).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText(/numbers/i).first()).toBeVisible({ timeout: 30_000 })
})
