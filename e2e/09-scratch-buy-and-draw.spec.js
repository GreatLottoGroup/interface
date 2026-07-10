// E2E (scratchcard #4): create card + buy & draw, covering WIN and NO-WIN with exact amounts (#11).
// Cards are minted by #0 via a helper; the BUYER is #1 (isolated — so the win-case net is clean:
// pay 10, win 9 → -1 GLC, without the creator's 90% rebate muddying it, per TEST-PLAN R1).
//   WIN  (9/10 card, buy&draw 10): 9 winning slots hit → prizePool → 0 ; buyer net = -10+9 = -1 GLC
//   NO-WIN (1/10 card, buy&draw 1 until an empty slot): payout 0 → buyer net = -1 GLC ; pool unchanged
import { test, expect, TEST_ACCOUNT_2 } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { setPermit, selectCoin, setDrawImmediately } from './helpers/pay.js'
import { fulfillDraw, currentBlock } from './helpers/mockReveal.js'
import { mintCardViem } from './helpers/scratchcard.js'
import { readScratchPrizePool, glcBalance, waitFor } from './helpers/onchain.js'

test.use({ account: TEST_ACCOUNT_2 })

const E18 = 10n ** 18n

async function buyAndDraw(page, tokenId, qty) {
  await page.goto(`/launch/scratchcard/card?tokenId=${tokenId}`)
  await connectWallet(page)
  await selectCoin(page, 'GLC')
  await page.waitForTimeout(800)
  await setPermit(page, true)
  await setDrawImmediately(page, true)
  await page.getByRole('spinbutton').first().fill(String(qty))
  const fromBlock = await currentBlock()
  await page.getByRole('button', { name: /buy & draw/i }).first().click()
  await fulfillDraw({ flow: 'scratchcard', fromBlock })
}

test('buy & draw a 9/10 card — 9 wins, exact net -1 GLC, pool cleared', async ({ page }) => {
  const buyer = TEST_ACCOUNT_2
  const tokenId = await mintCardViem({ price: 1n, quantity: 10n, awards: [[1n, 9n]] }) // 9/10 winning
  expect(await readScratchPrizePool(tokenId)).toBe(9n * E18)

  const g0 = await glcBalance(buyer)
  await buyAndDraw(page, tokenId, 10)

  // 9 winning slots paid out of the pool; buyer paid 10 GLC and won 9 → net exactly -1 GLC.
  await waitFor(() => glcBalance(buyer), (v) => v === g0 - 1n * E18, { timeoutMs: 40_000, label: 'buy&draw net' })
  expect(await readScratchPrizePool(tokenId)).toBe(0n) // all 9 winning slots consumed

  // buy&draw routed to my-cards?tab=drawing (need-9); after the callback the drawnKey effect
  // auto-switches to the Drawn tab. The Drawn filter renders the Ticket NFT + whole-token prize.
  await expect(page.getByTestId('card-filter-drawn')).toHaveAttribute('aria-selected', 'true', { timeout: 40_000 })
  await expect(page.getByTestId('ticket-nft-image').first()).toBeVisible({ timeout: 30_000 })

  // Page-display (#11, mirrors 08's #10 guard): winners render as WHOLE tokens (drawn-ticket-award)
  // and NEVER the wei-dust string — the E.2 display fix must hold on the buy&draw path too.
  await expect(page.getByText(/winner/i).first()).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('0.000000000000000001', { exact: false })).toHaveCount(0)
})

test('buy & draw a 1/10 card — a no-win draw pays nothing (exact)', async ({ page }) => {
  const buyer = TEST_ACCOUNT_2
  const tokenId = await mintCardViem({ price: 1n, quantity: 10n, awards: [[1n, 1n]] }) // 1/10 winning
  const pool0 = await readScratchPrizePool(tokenId)
  expect(pool0).toBe(1n * E18)

  // buy&draw 1 at a time until we hit an empty slot (pool unchanged = no payout). ~90% per try.
  let noWin = false
  for (let i = 0; i < 8 && !noWin; i++) {
    const g0 = await glcBalance(buyer)
    const poolBefore = await readScratchPrizePool(tokenId)
    await buyAndDraw(page, tokenId, 1)
    await page.waitForTimeout(1500) // let the callback settle
    const poolAfter = await readScratchPrizePool(tokenId)
    const net = (await glcBalance(buyer)) - g0
    if (poolAfter === poolBefore) {
      // no-win: pool untouched, buyer only paid the 1 GLC ticket price (no payout).
      expect(net).toBe(-1n * E18)
      noWin = true
    } else {
      // won this slot: pool dropped by exactly the prize, buyer net = -1 (paid) + 1 (won) = 0.
      expect(poolBefore - poolAfter).toBe(1n * E18)
      expect(net).toBe(0n)
    }
  }
  expect(noWin).toBe(true)
})
