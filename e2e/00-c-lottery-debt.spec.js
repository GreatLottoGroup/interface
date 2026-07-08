// E2E (#D.14, claimDebt): a winning ticket whose prize exceeds the available prize pool records a
// DEBT; the winner later claims it once the pool has funds. Debt is only possible when the pool is
// tiny, so this runs FIRST (before 00 opens the big investor positions), on the fresh deploy.
//
// Setup is viem-orchestrated (deterministic): #1 issues a ticket whose numbers hit exactly 2 front
// (= 1 GLC prize) vs the fixed seed. One buy funds the pool with only ~0.9 GLC, so the 1 GLC win
// short-pays → debt ~0.1 GLC. A second buy tops the pool up so the claim can pay. The CLAIM itself
// is driven through the my-tickets UI (the user-facing action under test).
import { test, expect, TEST_ACCOUNT_2 } from './fixtures/wallet.js'
import { formatUnits } from 'viem'
import { connectWallet } from './helpers/connect.js'
import { twoFrontWinNumbers, losingNumbers, issueLottoTicketViem, requestDrawViem } from './helpers/lotto.js'
import { revealSeq } from './helpers/mockReveal.js'
import { readDebt, glcBalance, waitFor } from './helpers/onchain.js'

test.use({ account: TEST_ACCOUNT_2 })

const E18 = 10n ** 18n

test('a short-paid win records debt, then the winner claims it via the UI', async ({ page }) => {
  const buyer = TEST_ACCOUNT_2

  // 1) Issue the engineered winning ticket (2-front → 1 GLC) — funds the pool with ~0.9 GLC.
  const tokenId = await issueLottoTicketViem(twoFrontWinNumbers())
  // 2) Draw it and reveal the fixed seed → the 1 GLC prize short-pays the ~0.9 pool → debt.
  const seq = await requestDrawViem(tokenId)
  await revealSeq({ flow: 'lottery', seq })

  const debt = await waitFor(() => readDebt(tokenId), (v) => v > 0n, { timeoutMs: 30_000, label: 'debt recorded' })
  expect(debt).toBeGreaterThan(0n)
  expect(debt).toBeLessThan(E18) // partial shortfall of the 1 GLC prize

  // 3) Top the pool up (a second buy adds ~0.9 GLC) so the debt is payable — use a LOSING ticket
  //    and draw it (loses → funds stay in the pool, and no held ticket leaks to later specs).
  const topUpId = await issueLottoTicketViem(losingNumbers())
  const topUpSeq = await requestDrawViem(topUpId)
  await revealSeq({ flow: 'lottery', seq: topUpSeq })

  // 4) Claim the debt through the UI. The card must SHOW the exact on-chain debt (UI ↔ chain).
  const bal0 = await glcBalance(buyer)
  await page.goto('/launch/lottery/my-tickets')
  await connectWallet(page)
  const c = page.locator(`[data-testid="ticket-card"][data-token-id="${tokenId}"]`)
  await expect(c.getByTestId('ticket-debt')).toHaveText(`${formatUnits(debt, 18)} GLC`, { timeout: 20_000 })
  await expect(c.getByTestId('ticket-action-claim-debt')).toBeVisible()
  await c.getByTestId('ticket-action-claim-debt').click()

  // Debt cleared exactly; winner balance up by the claimed debt amount; the debt row disappears.
  await waitFor(() => readDebt(tokenId), (v) => v === 0n, { timeoutMs: 30_000, label: 'debt cleared' })
  expect(await glcBalance(buyer)).toBe(bal0 + debt)
  await expect(c.getByTestId('ticket-debt')).toHaveCount(0, { timeout: 20_000 })
})
