// E2E (last, #19): the shared <PayCoin> panel (coin select + balance/allowance display + permit
// toggle + increase-allowance button) now backs lottery-buy / scratch-mint / scratch-buy /
// open-position. The pay-matrix SUBMIT paths are covered by 02/06/07/00; THIS spec covers the
// shared panel's NEW, previously-uncovered behavior:
//   (a) the displayed balance equals the on-chain balance right after selecting a coin,
//   (b) the increase-allowance button shows only when allowance < balance AND permit is off,
//   (c) clicking it approves the FULL balance (allowance display updates, button disappears), and
//   (d/e) — authoritatively, with a per-case setAllowance(...,0) so the branch is REAL rather than
//   riding a residual full-balance approval — a permit submit (leaves 0 allowance) vs an approve
//   submit (leaves a standing allowance) on open-position (the site whose tx path changed most).
//
// GLC everywhere (works with or without the Arbitrum fork); one USDC display check on lottery-buy
// (guarded by the fork) proves the 6-dec formatting + multi-coin selection.
import { formatUnits } from 'viem'
import { test, expect, addresses } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { selectCoin, setPermit } from './helpers/pay.js'
import {
  glcBalance, glcAllowance, usdcBalance, setAllowance, approveSpender, waitFor,
} from './helpers/onchain.js'
import { TEST_PRIVATE_KEY } from './setup/chain.js'
import { positionCountOf, waitForNewPosition } from './helpers/position.js'

const NO_FORK = process.env.E2E_NO_FORK === '1'

// coinShow renders GLC/USDC as Number(formatUnits(wei, dec)).toFixed(2) — mirror it exactly so the
// "displayed == on-chain" assertion is precise, not approximate.
const display = (wei, dec) => Number(formatUnits(wei, dec)).toFixed(2)

// The three sites whose <PayCoin> renders on page load (no tokenId / no card needed). buy-card is
// the same shared component but needs a live card in the URL — its selectCoin + submit are already
// exercised by 07, and the panel itself is unit-tested — so it is not re-driven here.
const DISPLAY_SITES = [
  { label: 'lottery buy',    url: '/launch/lottery/buy-ticket',    scope: 'lottery' },
  { label: 'scratch mint',   url: '/launch/scratchcard/mint-card', scope: 'scratch' },
  { label: 'open position',  url: '/launch/lottery/open-position', scope: 'lottery' },
]

test('PayCoin pre-selects USDC once a wallet connects (unified default)', async ({ page }) => {
  test.skip(NO_FORK, 'USDC requires the Arbitrum fork (E2E_NO_FORK=1 → GLC only)')
  await page.goto('/launch/lottery/buy-ticket')
  await connectWallet(page)
  // No manual pick — the shared panel defaults the selection to USDC on every payment site.
  await expect(page.getByTestId('coin-picker')).toContainText('USDC', { timeout: 20_000 })
  await expect(page.getByTestId('pay-balance')).toBeVisible()
})

for (const site of DISPLAY_SITES) {
  test(`PayCoin: GLC balance/allowance display + increase-allowance button — ${site.label}`, async ({ page }) => {
    const acct = addresses.testAccount
    const spender = approveSpender('GLC', site.scope)
    // Arm the approve/permit branch: 0 allowance guarantees the increase-allowance button shows.
    await setAllowance('GLC', TEST_PRIVATE_KEY, spender, 0n)

    await page.goto(site.url)
    await connectWallet(page)
    await selectCoin(page, 'GLC')
    await page.waitForTimeout(800) // let the async allowance/balance read settle

    // (a) displayed balance == on-chain balance; allowance shows the freshly-zeroed value.
    const bal = await glcBalance(acct)
    await expect(page.getByTestId('pay-balance')).toContainText(display(bal, 18))
    await expect(page.getByTestId('pay-allowance')).toContainText('0.00')

    // (b) Permit defaults ON (isPermit is seeded from the coin's permit capability), so the
    // increase-allowance button is hidden until permit is unchecked — then it shows (allowance <
    // balance), and re-checking permit hides it again.
    await expect(page.getByTestId('increase-allowance-btn')).toHaveCount(0)
    await setPermit(page, false)
    await expect(page.getByTestId('increase-allowance-btn')).toBeVisible()
    await setPermit(page, true)
    await expect(page.getByTestId('increase-allowance-btn')).toHaveCount(0)
    await setPermit(page, false)

    // (c) clicking increase-allowance approves the FULL balance to the site's spender; the
    // allowance display updates to the balance and the button disappears (allowance == balance).
    await page.getByTestId('increase-allowance-btn').click()
    await waitFor(() => glcAllowance(acct, spender), (a) => a >= bal, { label: `${site.label} approve` })
    await expect(page.getByTestId('pay-allowance')).toContainText(display(bal, 18))
    await expect(page.getByTestId('increase-allowance-btn')).toHaveCount(0)
  })
}

test('PayCoin: USDC (6-dec) balance display on lottery-buy', async ({ page }) => {
  test.skip(NO_FORK, 'USDC requires the Arbitrum fork (E2E_NO_FORK=1 → GLC only)')
  const acct = addresses.testAccount
  await setAllowance('USDC', TEST_PRIVATE_KEY, approveSpender('USDC'), 0n)

  await page.goto('/launch/lottery/buy-ticket')
  await connectWallet(page)
  await selectCoin(page, 'USDC')
  await page.waitForTimeout(800)

  const bal = await usdcBalance(acct)
  await expect(page.getByTestId('pay-balance')).toContainText(display(bal, 6))
  await expect(page.getByTestId('pay-allowance')).toContainText('0.00')
  // Permit defaults ON → uncheck to reveal the increase-allowance button.
  await setPermit(page, false)
  await expect(page.getByTestId('increase-allowance-btn')).toBeVisible()
})

test('open-position (GLC): permit submit leaves 0 allowance; approve submit leaves a standing allowance', async ({ page }) => {
  const acct = addresses.testAccount
  const spender = approveSpender('GLC', 'lottery')

  // ---- (d) PERMIT path — reset allowance to 0 so payExecute genuinely takes the permit branch ----
  await setAllowance('GLC', TEST_PRIVATE_KEY, spender, 0n)
  const before1 = await positionCountOf()
  await page.goto('/launch/lottery/open-position')
  await connectWallet(page)
  await selectCoin(page, 'GLC')
  await page.waitForTimeout(800)
  await setPermit(page, true)
  await page.getByPlaceholder(/amount/i).fill('1000')
  await page.getByRole('button', { name: /open position/i }).click()

  const pos1 = await waitForNewPosition(before1)
  expect(pos1).not.toBeNull()
  // Permit spends without leaving a standing ERC20 allowance.
  expect(await glcAllowance(acct, spender)).toBe(0n)

  // ---- (e) APPROVE path — reset to 0, permit off → payExecute approves full balance then deposits ----
  await setAllowance('GLC', TEST_PRIVATE_KEY, spender, 0n)
  const before2 = await positionCountOf()
  // Reload so the panel reads the externally-reset (0) allowance into its state before we submit.
  await page.reload()
  await connectWallet(page)
  await selectCoin(page, 'GLC')
  await page.waitForTimeout(800)
  await setPermit(page, false)
  await page.getByPlaceholder(/amount/i).fill('1000')
  await page.getByRole('button', { name: /open position/i }).click()

  const pos2 = await waitForNewPosition(before2)
  expect(pos2).not.toBeNull()
  // The approve branch granted a standing (full-balance) allowance.
  expect(await glcAllowance(acct, spender)).toBeGreaterThan(0n)
})
