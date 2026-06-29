// E2E: scratchcard create + buy & draw full flow.
//   connect → issue a card (awards) → open it → Buy & Draw 10 → fulfill Pyth callback → Drawn + Bonus.
//
// Card shape: quantity 10, one winning tier (prize 1 × count 9) so exactly one slot is empty
// (validateAwards requires sum(counts) < quantity). Buying & drawing all 10 consumes every slot,
// so the 9 winning slots are guaranteed hit → bonus > 0 deterministically.
import { test, expect } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { fulfillDraw, currentBlock } from './helpers/mockReveal.js'
import { cardCountOf, waitForNewCard } from './helpers/scratchcard.js'

test('create a card, then buy & draw it to completion', async ({ page }) => {
  await page.goto('/launch/scratchcard/mint-card')
  await connectWallet(page)

  // STEP 01 — basic info (pay with GLC; local chain has no real USDC).
  await page.getByPlaceholder('Lucky Star').fill('E2E Lucky Card')
  await page.getByRole('button', { name: /select coin/i }).click()
  await page.getByRole('button', { name: /\bGLC\b/ }).click()
  await page.getByPlaceholder('1.00').fill('1')
  // exact: the award "prize" input has placeholder "e.g. 1000" which also contains "1000".
  await page.getByPlaceholder('1000', { exact: true }).fill('10')

  // STEP 02 — one winning tier: prize 1 × count 9 (1 empty slot).
  await page.getByLabel('Tier 1 prize').fill('1')
  await page.getByLabel('Tier 1 count').fill('9')

  // STEP 05 — issue. Capture the creator's card count first so we can detect the new tokenId.
  const before = await cardCountOf()
  await page.getByRole('button', { name: /issue scratchcard/i }).click()
  const tokenId = await waitForNewCard(before)

  // Open the card and buy & draw the whole supply (10) so every winning slot is hit.
  await page.goto(`/launch/scratchcard/card?tokenId=${tokenId}`)
  await expect(page.getByText(/^Buy$/).first()).toBeVisible({ timeout: 30_000 })
  await page.getByRole('spinbutton').first().fill('10')

  const fromBlock = await currentBlock()
  await page.getByRole('button', { name: /buy & draw/i }).first().click()

  await fulfillDraw({ flow: 'scratchcard', fromBlock })

  // The per-card draw progress flips to the terminal "drawn" state and shows the bonus
  // (all 10 slots drawn, 9 winning × prize 1 → 9 GLC paid out). The DrawProgress component
  // renders the drawn status label + a "Bonus:" line; there is no separate "tickets minted"
  // copy (the on-chain ticket mint is what produces the bonus we assert here).
  await expect(page.getByText(/drawn/i).first()).toBeVisible({ timeout: 40_000 })
  await expect(page.getByText(/bonus:/i).first()).toBeVisible({ timeout: 40_000 })
})
