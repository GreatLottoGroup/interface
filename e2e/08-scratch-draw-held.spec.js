// E2E (scratchcard #3): draw held cards on the my-cards hub (draw-later path) and verify the WIN
// payout is EXACT and the prize DISPLAY is correct. Buyer = #1 holds 9/10-winning cards from 07.
//   payout = winner GLC delta (draw costs only the entropy fee, no GLC) — must be a WHOLE-GLC
//   multiple ≥ 1e18 (dust-bug guard: paying the integer prize as wei would give a tiny non-1e18 delta).
//   The Drawn filter renders the Ticket NFT (ticket-nft-image, click-to-enlarge) + a WHOLE-number
//   prize (drawn-ticket-award), NEVER the wei-dust string. Also asserts the need-9 auto-switch
//   (waiting → scratch-draw → drawing → callback → drawn) and the need-8 NFT lightbox.
//
// New flow (openspec scratchcard-draw-reveal-redesign): my-cards waiting tab → open DrawGate →
// pick "All" → scratch to draw; the old direct "Draw N" button + my-tickets page are gone.
import { test, expect, TEST_ACCOUNT_2 } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { fulfillDraw, currentBlock } from './helpers/mockReveal.js'
import { recentCardTokenIds, drawHeldViaGate } from './helpers/scratchcard.js'
import { readCardBalance, readTicketsCount, readScratchPrizePool, glcBalance, waitFor } from './helpers/onchain.js'

test.use({ account: TEST_ACCOUNT_2 })

const E18 = 10n ** 18n

test('draw held cards via DrawGate — exact whole-GLC payout, drawn NFT + prize display (no dust)', async ({ page }) => {
  const buyer = TEST_ACCOUNT_2
  // Find a card the buyer holds (bought in 07).
  const ids = await recentCardTokenIds(4)
  let tokenId, held = 0n
  for (const id of ids) {
    const b = await readCardBalance(buyer, id)
    if (b > 0n) { tokenId = id; held = b; break }
  }
  expect(held).toBeGreaterThan(0n)

  const tickets0 = await readTicketsCount(buyer)
  const glc0 = await glcBalance(buyer)
  const pool0 = await readScratchPrizePool(tokenId) // prize pool before the draw (for exact conservation)

  await page.goto('/launch/scratchcard/my-cards')
  await connectWallet(page)
  // waiting tab is the default; the held card is enumerated with its token id.
  await expect(page.getByTestId('card-filter-waiting')).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator(`[data-testid="scratch-card"][data-token-id="${tokenId}"]`)).toBeVisible({ timeout: 20_000 })

  const fromBlock = await currentBlock()
  await drawHeldViaGate(page, { tokenId, all: true })

  // need-9: firing the draw switches to the Drawing tab.
  await expect(page.getByTestId('card-filter-drawing')).toHaveAttribute('aria-selected', 'true', { timeout: 20_000 })

  await fulfillDraw({ flow: 'scratchcard', fromBlock })

  // all:true consumes the FULL held balance → exactly `held` tickets mint.
  const tickets1 = await waitFor(() => readTicketsCount(buyer), (v) => v === tickets0 + held, { timeoutMs: 40_000, label: 'tickets minted' })
  expect(tickets1).toBe(tickets0 + held)

  // ---- exact payout: winner's GLC rise == the card's prize-pool drop (conservation), whole-GLC ----
  const payout = (await glcBalance(buyer)) - glc0
  const poolDrop = pool0 - (await readScratchPrizePool(tokenId))
  expect(payout).toBe(poolDrop)             // paid EXACTLY out of the card's prize pool
  expect(payout % E18).toBe(0n)             // whole GLC — NOT wei dust
  expect(payout).toBeGreaterThan(0n)        // ≥1 winning slot (held=3 on a 9/10 card → ≥2 wins)

  // ---- need-9 auto-switch: callback completion carries the user to the Drawn tab ----
  await expect(page.getByTestId('card-filter-drawn')).toHaveAttribute('aria-selected', 'true', { timeout: 40_000 })

  // ---- display: Drawn tab renders the Ticket NFT + a whole-number prize, never the dust string ----
  await expect(page.getByTestId('ticket-nft-image').first()).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText(/winner/i).first()).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('drawn-ticket-award').first()).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('0.000000000000000001', { exact: false })).toHaveCount(0)

  // ---- need-8: the drawn NFT opens a click-to-enlarge lightbox ----
  await page.getByTestId('ticket-nft-image').first().click()
  await expect(page.getByTestId('nft-lightbox')).toBeVisible({ timeout: 10_000 })
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('nft-lightbox')).toHaveCount(0)
})
