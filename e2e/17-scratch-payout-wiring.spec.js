// E2E (#D.14, claimPayout): the scratch payout soft-fail fallback + its claim UI.
//
// IMPORTANT: the soft-fail path itself is NOT triggerable in a normal E2E — payBonus pays in GLC,
// a plain ERC20 with no transfer hook / no blacklist, so the payout transfer to an EOA winner
// never reverts → pendingPayoutOf stays 0 and the callback never falls back to _pendingPayouts.
// (The soft-fail branch is a defensive fallback for hypothetical hookable/blacklisting tokens;
// its logic is covered by the PrizePool Foundry tests: soft-fail → claimPayout.) So here we verify
// the HAPPY path + the read/UI wiring: a real win pays the winner DIRECTLY (not via pending), and
// the "Pending payouts" surface reflects the empty state.
import { test, expect, TEST_ACCOUNT_2 } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { selectCoin, setPermit, setDrawImmediately } from './helpers/pay.js'
import { fulfillDraw, currentBlock } from './helpers/mockReveal.js'
import { mintCardViem } from './helpers/scratchcard.js'
import { readScratchPendingPayout, readScratchPrizePool, waitFor } from './helpers/onchain.js'

test.use({ account: TEST_ACCOUNT_2 })

const E18 = 10n ** 18n

test('scratch win pays directly (no soft-fail → pending stays 0); claim surface shows empty', async ({ page }) => {
  const buyer = TEST_ACCOUNT_2
  const tokenId = await mintCardViem({ price: 1n, quantity: 10n, awards: [[1n, 9n]] })

  const pool0 = await readScratchPrizePool(tokenId)
  await page.goto(`/launch/scratchcard/card?tokenId=${tokenId}`)
  await connectWallet(page)
  await selectCoin(page, 'GLC')
  await page.waitForTimeout(800)
  await setPermit(page, true)
  await setDrawImmediately(page, true)
  await page.getByRole('spinbutton').first().fill('3')
  const fromBlock = await currentBlock()
  await page.getByRole('button', { name: /buy & draw/i }).first().click()
  await fulfillDraw({ flow: 'scratchcard', fromBlock }) // awaits reveal → draw settled

  // A win occurred (pool drained by the direct payout) AND nothing routed to pending payouts —
  // i.e. the winner was paid DIRECTLY (no soft-fail), which is the only reachable path with GLC.
  await waitFor(() => readScratchPrizePool(tokenId), (v) => v < pool0, { timeoutMs: 40_000, label: 'payout drained pool' })
  expect(await readScratchPendingPayout(buyer)).toBe(0n) // no soft-fail with GLC

  // Pending payouts moved into the my-cards CardHub top banner (openspec change), which renders
  // ONLY when there's an outstanding payout. With a direct-paid win, pendingPayoutOf==0, so the
  // banner (and its amount testid) must be absent — the empty state.
  await page.goto('/launch/scratchcard/my-cards')
  await connectWallet(page)
  await expect(page.getByTestId('card-filter-waiting')).toBeVisible({ timeout: 20_000 }) // hub loaded
  await expect(page.getByTestId('pending-payout-amount')).toHaveCount(0)
  await expect(page.getByTestId('action-claim-payout')).toHaveCount(0)
})
