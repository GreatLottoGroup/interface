// E2E (M0, runs FIRST — before any spend): the /mine page must show wallet balances as WHOLE
// tokens, using each coin's own decimals. This is the direct guard for the "shows wei / wrong
// decimals" class of bug: GLC (18 dec) and USDC (6 dec) both hold 10,000,000 whole after deploy,
// so both must render "10000000" — NOT a dust/huge number from formatting with the wrong scale.
import { formatUnits } from 'viem'
import { test, expect, addresses } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { glcBalance, usdcBalance } from './helpers/onchain.js'

test('mine page shows GLC + USDC balances as whole tokens (not wei)', async ({ page }) => {
  const acct = addresses.testAccount
  const glcWei = await glcBalance(acct)     // 10,000,000 × 1e18
  const usdcWei = await usdcBalance(acct)   // 10,000,000 × 1e6
  expect(glcWei).toBe(10_000_000n * 10n ** 18n)
  expect(usdcWei).toBe(10_000_000n * 10n ** 6n)

  // Expected display strings (whole tokens) vs the wrong-decimals rendering.
  const glcShown = formatUnits(glcWei, 18)   // "10000000"
  const usdcShown = formatUnits(usdcWei, 6)  // "10000000"
  const usdcWrong = formatUnits(usdcWei, 18) // "0.00000001" — what a 18-dec bug would show
  expect(usdcShown).not.toBe(usdcWrong)

  await page.goto('/launch/mine')
  await connectWallet(page)

  // The wallet-balances card lists one row per coin. Both must show the whole-token amount.
  await expect(page.getByText(glcShown, { exact: false }).first()).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText(usdcShown, { exact: false }).first()).toBeVisible({ timeout: 20_000 })

  // Guard: the wrong (18-dec) USDC rendering must NOT appear anywhere on the page.
  await expect(page.getByText(usdcWrong, { exact: true })).toHaveCount(0)
})
