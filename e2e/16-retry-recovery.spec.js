// E2E (#D.14, retryRequest): the recovery path when a draw's Pyth callback fails. We simulate the
// failure with MockEntropy.markCallbackFailed (→ UI 'recoverable', contract allows retry — no time
// manipulation needed). The user then Re-draws (retryRequest) from the card's pending list, which
// re-requests entropy under a new sequence; fulfilling THAT completes the draw (tickets minted).
// Buyer = #1; card minted by #0 via helper (isolation).
import { test, expect, TEST_ACCOUNT_2 } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { selectCoin, setPermit, setDrawImmediately } from './helpers/pay.js'
import { mintCardViem } from './helpers/scratchcard.js'
import { getRequestSeq, markCallbackFailed, waitForRetriedSeq, revealSeq, currentBlock } from './helpers/mockReveal.js'
import { readTicketsCount as ticketsCount, waitFor } from './helpers/onchain.js'

test.use({ account: TEST_ACCOUNT_2 })

const QTY = 2

test('a failed-callback draw is recovered via Re-draw (retryRequest) and completes', async ({ page }) => {
  const buyer = TEST_ACCOUNT_2
  const tokenId = await mintCardViem({ price: 1n, quantity: 10n, awards: [[1n, 9n]] })

  await page.goto(`/launch/scratchcard/card?tokenId=${tokenId}`)
  await connectWallet(page)
  await selectCoin(page, 'GLC')
  await page.waitForTimeout(800)
  await setPermit(page, true)
  await setDrawImmediately(page, true)
  await page.getByRole('spinbutton').first().fill(String(QTY))

  const tickets0 = await ticketsCount(buyer)
  const fromBlock1 = await currentBlock()
  await page.getByRole('button', { name: /buy & draw/i }).first().click()

  // Capture the request seq WITHOUT fulfilling, then simulate a failed Pyth callback.
  const seq = await getRequestSeq({ flow: 'scratchcard', fromBlock: fromBlock1 })
  await markCallbackFailed({ flow: 'scratchcard', seq })

  // Recovery lives on the my-cards Drawing tab now (the purchase page no longer hosts in-flight /
  // recovery UI, openspec change). Navigate there; the watcher reclassifies the localStorage-backed
  // pending → recoverable and PendingDrawList surfaces the Re-draw action.
  await page.goto('/launch/scratchcard/my-cards?tab=drawing')
  await connectWallet(page)

  // Re-draw (retryRequest): two-step confirm — click "Re-draw", then confirm "Re-draw".
  const reDraw = page.getByRole('button', { name: /re-draw/i })
  await expect(reDraw.first()).toBeVisible({ timeout: 30_000 }) // becomes visible once 'recoverable'
  await reDraw.first().click()
  const fromBlock2 = await currentBlock()
  await page.getByRole('button', { name: /re-draw/i }).first().click() // confirm (.first(): trigger/confirm are mutually exclusive today, but be safe if a 2nd row appears)

  // The retry re-requests under a new sequence (RequestRetried.newSequenceNumber). Fulfilling it
  // runs the callback → mints the QTY tickets → the draw is recovered.
  const newSeq = await waitForRetriedSeq({ fromBlock: fromBlock2 })
  await revealSeq({ flow: 'scratchcard', seq: newSeq })

  const target = tickets0 + BigInt(QTY)
  // Shared waitFor throws with the last value on timeout (TEST-PLAN C.4) — a stalled retry is
  // diagnosable here instead of surfacing as a bare toBe mismatch below.
  const tickets1 = await waitFor(() => ticketsCount(buyer), (v) => v >= target, { timeoutMs: 40_000, label: 'retry tickets' })
  expect(tickets1).toBe(target) // retry completed the draw
})
