// E2E (scratchcard #3): draw an already-held card from my-cards (the draw-later path), then
// confirm the drawn ticket appears in my-tickets. Depends on 07 (held cards of this kind).
import { test, expect } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { addresses } from './fixtures/wallet.js'
import { latestCardTokenId } from './helpers/scratchcard.js'
import { fulfillDraw, currentBlock } from './helpers/mockReveal.js'
import { readCardBalance, readTicketsCount, waitFor } from './helpers/onchain.js'

test('draw a held card from my-cards and see the drawn ticket', async ({ page }) => {
  const tokenId = await latestCardTokenId()
  const held = await readCardBalance(addresses.testAccount, tokenId)
  expect(held).toBeGreaterThan(0n) // held from 07
  const tickets0 = await readTicketsCount(addresses.testAccount)

  await page.goto('/launch/scratchcard/my-cards')
  await connectWallet(page)

  // The card tile exposes a "Draw N" button (draw-later path: useScratchCard.draw).
  await expect(page.getByText(new RegExp(`#${tokenId}\\b`)).first()).toBeVisible({ timeout: 20_000 })
  const fromBlock = await currentBlock()
  await page.getByRole('button', { name: /^draw \d+/i }).first().click()

  // Fulfill the Pyth callback for the request the UI just emitted.
  await fulfillDraw({ flow: 'scratchcard', fromBlock })

  // On-chain: tickets minted (held balance consumed → tickets grew).
  const tickets1 = await waitFor(() => readTicketsCount(addresses.testAccount), (v) => v > tickets0, { timeoutMs: 40_000 })
  expect(tickets1).toBeGreaterThan(tickets0)

  // UI: my-tickets surfaces a drawn ticket (with a 9/10 winning card, at least one Winner).
  await page.goto('/launch/scratchcard/my-tickets')
  await expect(page.getByText(/ticket #/i).first()).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText(/winner/i).first()).toBeVisible({ timeout: 30_000 })
})
