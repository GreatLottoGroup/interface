// E2E (#11, perturbs vault supply — one of the later specs; Playwright runs specs alphabetically so
// 12-21 actually run AFTER this, but none of them depend on the vault share total): redeem an EXACT
// partial share amount, then deposit again. This is the most direct "input N but sent as wei → tiny
// amount" guard: the vault uses ERC4626 wei semantics, so redeeming "1000" must move EXACTLY
// 1000·1e18 shares (not 1000n).
//   shares0 - after == 1000·1e18            (exact — a missing parseAmount would give a 1000n delta)
//   GLC received   == previewRedeem(1000·1e18)  (exact)
//   deposit MAX    → shares += previewDeposit(maxDeposit)  (exact — no conditional skip)
import { formatUnits } from 'viem'
import { test, expect, addresses } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import {
  readVaultShares, readPreviewRedeem, readMaxDeposit, readPreviewDeposit, glcBalance, waitFor,
} from './helpers/onchain.js'

const E18 = 10n ** 18n
const REDEEM = 1000n

test('redeem exact vault shares, then deposit again (exact)', async ({ page }) => {
  const acct = addresses.testAccount
  const shares0 = await readVaultShares(acct)
  expect(shares0).toBeGreaterThan(REDEEM * E18)
  const bal0 = await glcBalance(acct)
  const expectedAssets = await readPreviewRedeem(REDEEM * E18)

  await page.goto('/launch/vault')
  await connectWallet(page)

  // ---- redeem 1000 shares (exact) ----
  await expect(page.getByText(/total assets/i).first()).toBeVisible({ timeout: 20_000 })
  // Page-display (D.11 / A.8): myShares renders as whole shares. Scope to the field's own testid
  // + EXACT text — a raw-wei bug would substring-match "1000" inside "1000…000", and .first()
  // could hit the identical totalShares row (sole depositor); both would mask a display bug.
  const myShares = page.getByTestId('vault-my-shares')
  await expect(myShares).toBeVisible({ timeout: 20_000 })
  await expect(myShares).toHaveText(formatUnits(shares0, 18))
  await page.getByPlaceholder(/GLSV shares/i).fill(REDEEM.toString())
  await expect(page.getByText(/you receive/i).first()).toBeVisible()
  // The "you receive" preview shows the exact assets out — matches on-chain previewRedeem, not dust.
  const youReceive = page.getByTestId('vault-you-receive')
  await expect(youReceive).toBeVisible({ timeout: 20_000 })
  await expect(youReceive).toHaveText(formatUnits(expectedAssets, 18))
  await page.getByRole('button', { name: /^redeem$/i }).click()

  await waitFor(() => readVaultShares(acct), (v) => v === shares0 - REDEEM * E18, { timeoutMs: 30_000, label: 'redeem shares' })
  expect(await glcBalance(acct)).toBe(bal0 + expectedAssets) // exact assets out (not dust)

  // ---- deposit MAX back into the freed cap (exact, no conditional skip) ----
  // The redeem above dropped totalAssets, so maxDeposit is now > 0 (freed cap). MAX fills
  // formatUnits(maxDeposit,18); parseAmount round-trips it exactly, so the UI deposits exactly
  // `maxAssets` asset-wei → shares grow by previewDeposit(maxAssets) (OZ ERC4626 rounding).
  await page.reload()
  await connectWallet(page)
  await expect(page.getByText(/total assets/i).first()).toBeVisible({ timeout: 20_000 })
  const sharesBeforeDep = await readVaultShares(acct)
  const maxAssets = await readMaxDeposit(acct)
  const expectedMinted = await readPreviewDeposit(maxAssets)
  expect(maxAssets).toBeGreaterThan(0n) // redeem freed cap — deposit MUST be possible (no silent skip)

  const depositBtn = page.getByRole('button', { name: /^deposit$/i })
  await page.getByRole('button', { name: /^max$/i }).first().click()
  await expect(depositBtn).toBeEnabled({ timeout: 20_000 })
  await depositBtn.click()
  await waitFor(() => readVaultShares(acct), (v) => v === sharesBeforeDep + expectedMinted, { timeoutMs: 30_000, label: 'redeposit' })
  expect(await readVaultShares(acct)).toBe(sharesBeforeDep + expectedMinted) // exact minted shares
})
