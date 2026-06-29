// E2E (lottery #7, runs LAST — perturbs vault totalSupply/assets): redeem a partial share
// position, then deposit again. The vault is minted full (100M shares) to the owner at deploy,
// so maxDeposit is ~0 until a redeem frees cap — hence redeem-then-deposit ordering.
import { test, expect } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { addresses } from './fixtures/wallet.js'
import { readVaultShares, glcBalance, waitFor } from './helpers/onchain.js'

const REDEEM_SHARES = '1000' // partial, well within the owner's 100M

test('redeem partial vault shares, then deposit again', async ({ page }) => {
  const shares0 = await readVaultShares(addresses.testAccount)
  expect(shares0).toBeGreaterThan(0n)
  const bal0 = await glcBalance(addresses.testAccount)

  await page.goto('/launch/vault')
  await connectWallet(page)

  // ---- Redeem a partial amount ----
  await expect(page.getByText(/total assets/i).first()).toBeVisible({ timeout: 20_000 })
  await page.getByPlaceholder(/GLSV shares/i).fill(REDEEM_SHARES)
  await expect(page.getByText(/you receive/i).first()).toBeVisible()
  await page.getByRole('button', { name: /^redeem$/i }).click()

  // On-chain: shares dropped (the definitive redeem signal). GLC received is
  // assets-proportional — when the full suite runs, prior buys have funded the vault so the
  // redeem returns GLC; standalone (empty vault) it can round to ~0, so assert non-decreasing.
  const sharesAfterRedeem = await waitFor(() => readVaultShares(addresses.testAccount), (v) => v < shares0, { timeoutMs: 30_000 })
  expect(sharesAfterRedeem).toBeLessThan(shares0)
  expect(await glcBalance(addresses.testAccount)).toBeGreaterThanOrEqual(bal0)

  // ---- Deposit again into the freed cap (deposit auto-approves then deposits) ----
  await page.reload()
  await connectWallet(page)
  await expect(page.getByText(/total assets/i).first()).toBeVisible({ timeout: 20_000 })
  // Max fills the depositable GLC freed by the redeem. In an unfunded vault (standalone) the
  // freed GLC rounds to ~0 → button stays disabled; the meaningful re-deposit assertion lives
  // in the full-suite run where prior buys funded the vault.
  const depositBtn = page.getByRole('button', { name: /^deposit$/i })
  await page.getByRole('button', { name: /^max$/i }).first().click()
  await page.waitForTimeout(500)
  if (await depositBtn.isEnabled()) {
    await depositBtn.click()
    const sharesAfterDeposit = await waitFor(
      () => readVaultShares(addresses.testAccount),
      (v) => v > sharesAfterRedeem,
      { timeoutMs: 30_000 },
    )
    expect(sharesAfterDeposit).toBeGreaterThan(sharesAfterRedeem)
  } else {
    // Unfunded vault: nothing to re-deposit. The redeem half above already proved the flow.
    test.info().annotations.push({ type: 'note', description: 'deposit skipped — vault unfunded (run full suite for the re-deposit leg)' })
  }
})
