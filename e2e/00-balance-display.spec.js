// E2E (M0, runs FIRST — before any spend): the /mine page must show wallet balances as WHOLE
// tokens, using each coin's own decimals. This is the direct guard for the "shows wei / wrong
// decimals" class of bug. The test account was minted 10,000,000 whole of each coin at deploy
// (A.2), so GLC (18 dec) and USDC (6 dec) both render "10000000.00".
//
// WHY THE OLD VERSION MISSED A REAL BUG (2026-07): it used
//   getByText("10000000", { exact: false }).first()
// The /mine page has TWO cards — WALLET BALANCES and MY GREATLOTTO COIN. The bug made WALLET
// BALANCES render GLC as raw wei ("1e+25", Number(1e25).toFixed(2)) while MY GREATLOTTO COIN
// rendered the correct "10000000.00". `.first()` + substring matched the CORRECT sibling card,
// so the assertion passed while the broken card shipped. Fixed here by (a) scoping to each card's
// own value via data-testid, (b) asserting the exact whole-token string, (c) asserting the two
// GLC readouts are identical (they read the same on-chain balance), and (d) a page-wide guard
// that scientific-notation ("e+") never appears.
import { formatUnits } from 'viem'
import { test, expect, addresses } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { glcBalance, usdcBalance } from './helpers/onchain.js'
import { displayAmount } from './helpers/format.js'

// The /mine cards format token amounts to 2 decimals + thousands separators (coinShow →
// toFixed(2) → groupThousands). `shown` is the ungrouped numeric string used for the digits()
// equality checks; on-screen text is grouped, so the toContainText assertions use displayAmount().
const shown = (wei, decimals) => Number(formatUnits(wei, decimals)).toFixed(2)
const digits = (s) => (s || '').replace(/[^0-9.]/g, '')

test('mine page shows GLC + USDC balances as whole tokens (not wei)', async ({ page }) => {
  const acct = addresses.testAccount
  const glcWei = await glcBalance(acct)     // 10,000,000 × 1e18
  const usdcWei = await usdcBalance(acct)   // 10,000,000 × 1e6
  expect(glcWei).toBe(10_000_000n * 10n ** 18n)
  expect(usdcWei).toBe(10_000_000n * 10n ** 6n)

  const glcShown = shown(glcWei, 18)   // "10000000.00" — ungrouped, for the digits() equality check

  await page.goto('/launch/mine')
  await connectWallet(page)

  // --- WALLET BALANCES card, scoped per coin (data-testid="wallet-balance-<COIN>") ----------
  const glcCell = page.getByTestId('wallet-balance-GLC')
  const usdcCell = page.getByTestId('wallet-balance-USDC')

  // Whole-token amount must be present (web-first assertion retries until the async read lands).
  // On-screen text is comma-grouped → assert the grouped form ("10,000,000.00").
  await expect(glcCell).toContainText(displayAmount(glcWei, 18), { timeout: 20_000 })
  await expect(usdcCell).toContainText(displayAmount(usdcWei, 6), { timeout: 20_000 })

  // The exact failure signature: raw wei rendered as a JS number → "1e+25". Guard both cells.
  await expect(glcCell).not.toContainText('e+')
  await expect(usdcCell).not.toContainText('e+')
  // And the raw-wei overshoot the wrong-decimals path would print for USDC (1e13 → "…0000.00").
  await expect(usdcCell).not.toContainText('10000000000000')

  // --- MY GREATLOTTO COIN card reads the SAME on-chain GLC balance → identical display --------
  const myCoinCell = page.getByTestId('mycoin-balance')
  await expect(myCoinCell).toContainText(displayAmount(glcWei, 18), { timeout: 20_000 })

  const walletGlc = digits(await glcCell.textContent())
  const myCoinGlc = digits(await myCoinCell.textContent())
  expect(walletGlc).toBe(myCoinGlc)
  expect(walletGlc).toBe(glcShown)

  // --- page-wide belt-and-suspenders: scientific notation must never appear anywhere ----------
  await expect(page.getByText(/\d[eE]\+\d/)).toHaveCount(0)
})
