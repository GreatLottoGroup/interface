// E2E (lottery #1): open investment positions across the payment matrix, asserting EXACT on-chain
// amounts (not just >0). Opens 4 positions — one per {GLC,USDC}×{approve,permit} combo — which
// also gives 02/03 several alive positions to accrue investor benefit into (multi-position, #13).
//
// Amount checks (the core of this suite):
//   principal == P·1e18 (stored via getAmount, GLC 18-dec) — regardless of pay currency
//   benefitCap == principal·1300/1000
//   payer balance drops EXACTLY: GLC → P·1e18, USDC → P·1e6 (6-dec!) — catches wei/whole misunit
import { formatUnits } from 'viem'
import { test, expect, addresses } from './fixtures/wallet.js'
import { TEST_PRIVATE_KEY } from './setup/chain.js'
import { connectWallet } from './helpers/connect.js'
import { selectCoin, setPermit } from './helpers/pay.js'
import { positionCountOf, waitForNewPosition } from './helpers/position.js'
import { readPosition, glcBalance, usdcBalance, setAllowance, approveSpender } from './helpers/onchain.js'

const E18 = 10n ** 18n
const E6 = 10n ** 6n

// One position per pay combo. Distinct principals so we can eyeball which is which on-chain.
const CASES = [
  { coin: 'GLC', permit: false, principal: 100000n },
  { coin: 'GLC', permit: true, principal: 50000n },
  { coin: 'USDC', permit: false, principal: 30000n },
  { coin: 'USDC', permit: true, principal: 20000n },
]

test('open positions across the pay matrix with exact principal/cap/balance deltas', async ({ page }) => {
  const acct = addresses.testAccount
  const before = await positionCountOf()

  for (const c of CASES) {
    const glc0 = await glcBalance(acct)
    const usdc0 = await usdcBalance(acct)
    const prevCount = await positionCountOf()

    // Re-arm the pay branch (see 02): zero this coin's allowance so BOTH the approve and permit
    // combos genuinely run their branch. Do it before the fresh nav so the panel reads 0 on load —
    // hence the goto is INSIDE the loop (a single load outside would carry a stale full allowance).
    await setAllowance(c.coin, TEST_PRIVATE_KEY, approveSpender(c.coin, 'lottery'), 0n)

    await page.goto('/launch/lottery/open-position')
    await connectWallet(page)

    // Select coin via the shared CoinPicker (open-position now uses the shared <PayCoin> panel),
    // set auth (setPermit waits for the zeroed-allowance toggle; throws if absent), fill, submit.
    await selectCoin(page, c.coin)
    await setPermit(page, c.permit, { required: true })
    await page.getByPlaceholder(/amount/i).fill(c.principal.toString())
    await page.getByRole('button', { name: /open position/i }).click()

    const posId = await waitForNewPosition(prevCount)

    // ---- exact on-chain amounts ----
    const pos = await readPosition(posId)
    expect(pos.principal).toBe(c.principal * E18)                 // stored in GLC-wei via getAmount
    expect(pos.poolRemaining).toBe(c.principal * E18)
    expect(pos.benefitCap).toBe((c.principal * E18 * 1300n) / 1000n)
    expect(pos.alive).toBe(true)

    // ---- exact payer balance delta (the misunit guard) ----
    if (c.coin === 'GLC') {
      expect(await glcBalance(acct)).toBe(glc0 - c.principal * E18)
      expect(await usdcBalance(acct)).toBe(usdc0)                 // untouched
    } else {
      expect(await usdcBalance(acct)).toBe(usdc0 - c.principal * E6) // 6-dec!
      expect(await glcBalance(acct)).toBe(glc0)                   // untouched
    }
  }

  // ---- multi-position enumeration (#13) ----
  expect(await positionCountOf()).toBe(before + CASES.length)

  // UI: newest position card visible + detail controls present.
  const latest = await waitForNewPosition(before + CASES.length - 1)
  const card = page.getByRole('button', { name: new RegExp(`#${latest}\\b`) }).first()
  await expect(card).toBeVisible({ timeout: 20_000 })
  await card.click()
  await expect(page.getByRole('button', { name: /claim benefit/i })).toBeVisible()
  await expect(page.getByRole('button', { name: /redeem/i })).toBeVisible()

  // Page-display amount (D.1 / A.8): the detail card renders principal as WHOLE tokens via
  // formatAmount (a large, distinctive number like "20000"), NOT wei/dust or wrong-decimals.
  // Scope to the principal field's testid + EXACT text (.first() could otherwise match another
  // position/field showing the same value). PositionDetail early-returns, so the id is unique.
  const latestPrincipal = (await readPosition(latest)).principal
  const principalCell = page.getByTestId('position-principal')
  await expect(principalCell).toBeVisible({ timeout: 20_000 })
  await expect(principalCell).toHaveText(formatUnits(latestPrincipal, 18))

  // Management list renders the owner's position. The lottery admin was redesigned (feat da0ca22)
  // to auto-list ALL positions in a global paged table — the old per-owner "owner address" lookup
  // + "load by owner" button were removed. With <20 positions in this spec's fresh-state context
  // the newest sits on the first (auto-loaded) page, so just navigate and assert it shows.
  await page.goto('/launch/management/lottery')
  await expect(page.getByText(new RegExp(`#${latest}\\b`)).first()).toBeVisible({ timeout: 20_000 })
})
