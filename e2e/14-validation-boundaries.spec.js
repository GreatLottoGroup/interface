// E2E (#D.13): client-side amount/quantity boundary guards — the front line against sending a
// malformed amount to the chain. All self-contained (no chain writes), so no ordering deps.
import { test, expect, addresses } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { selectCoin } from './helpers/pay.js'
import { readVaultShares } from './helpers/onchain.js'
import { formatUnits } from 'viem'

test('scratch mint form blocks zero/empty price and quantity', async ({ page }) => {
  await page.goto('/launch/scratchcard/mint-card')
  await connectWallet(page)
  await page.getByPlaceholder('Lucky Star').fill('E2E boundary')
  await selectCoin(page, 'GLC')

  const issueBtn = page.getByRole('button', { name: /issue scratchcard/i })

  // price 0 → blocked
  await page.getByPlaceholder('1.00').fill('0')
  await page.getByPlaceholder('1000', { exact: true }).fill('10')
  await page.getByLabel('Tier 1 prize').fill('1')
  await page.getByLabel('Tier 1 count').fill('9')
  await expect(issueBtn).toBeDisabled({ timeout: 20_000 })

  // fractional price: '.' is stripped (whole-token only) — never reaches the chain as a fraction
  await page.getByPlaceholder('1.00').fill('1.5')
  await expect(page.getByPlaceholder('1.00')).toHaveValue('15') // digits only, '.' removed

  // valid whole values → enabled
  await page.getByPlaceholder('1.00').fill('1')
  await expect(issueBtn).toBeEnabled({ timeout: 20_000 })

  // empty quantity → blocked again
  await page.getByPlaceholder('1000', { exact: true }).fill('')
  await expect(issueBtn).toBeDisabled({ timeout: 20_000 })
})

test('vault redeem blocks amounts over the holder balance and zero', async ({ page }) => {
  const acct = addresses.testAccount
  const shares = await readVaultShares(acct)
  const redeemBtn = page.getByRole('button', { name: /^redeem$/i })

  await page.goto('/launch/vault')
  await connectWallet(page)
  await expect(page.getByText(/total assets/i).first()).toBeVisible({ timeout: 20_000 })

  // over balance → warning + disabled (shares are 18-dec; input is whole shares)
  const over = formatUnits(shares, 18) // whole shares held
  await page.getByPlaceholder(/GLSV shares/i).fill(`${BigInt(Math.ceil(Number(over))) + 1000000n}`)
  await expect(redeemBtn).toBeDisabled({ timeout: 20_000 })

  // zero → disabled
  await page.getByPlaceholder(/GLSV shares/i).fill('0')
  await expect(redeemBtn).toBeDisabled({ timeout: 20_000 })

  // valid small amount → enabled
  await page.getByPlaceholder(/GLSV shares/i).fill('100')
  await expect(redeemBtn).toBeEnabled({ timeout: 20_000 })
})
