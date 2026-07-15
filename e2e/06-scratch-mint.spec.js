// E2E (scratchcard #1): mint cards across the payment matrix with EXACT prize-pool funding (#8).
// Each card: price=1, qty=10, tier[prize=1,count=9] (9/10 winning face, for 08/09). Minting pulls
// the prize pool upfront from the creator:
//   _prizePool == getAmount(1×9) == 9e18 (GLC-denominated, regardless of pay coin)
//   card.price == 1 (WHOLE-token storage, not 1e18)
//   creator pays EXACTLY 9e18 GLC  or  9e6 USDC (6-dec) — the misunit guard
// After mint, the card is visible in BOTH manage-cards and the buy-card explore list.
import { test, expect, addresses } from './fixtures/wallet.js'
import { TEST_PRIVATE_KEY } from './setup/chain.js'
import { connectWallet } from './helpers/connect.js'
import { setPermit, selectCoinPicker } from './helpers/pay.js'
import { cardCountOf, waitForNewCard } from './helpers/scratchcard.js'
import { readCardOverview, glcBalance, usdcBalance, setAllowance, approveSpender } from './helpers/onchain.js'

const E18 = 10n ** 18n
const E6 = 10n ** 6n
const CASES = [
  { coin: 'GLC', permit: false },
  { coin: 'GLC', permit: true },
  { coin: 'USDC', permit: false },
  { coin: 'USDC', permit: true },
]

test('mint cards across the pay matrix with exact prize-pool funding', async ({ page }) => {
  const acct = addresses.testAccount
  let lastTokenId

  for (const c of CASES) {
    const before = await cardCountOf()
    const glc0 = await glcBalance(acct)
    const usdc0 = await usdcBalance(acct)

    // Re-arm the pay branch (see 02): zero this coin's allowance to the scratch pool / GLC contract
    // so the permit combo actually signs a permit instead of riding a residual full approval.
    await setAllowance(c.coin, TEST_PRIVATE_KEY, approveSpender(c.coin, 'scratch'), 0n)

    await page.goto('/launch/scratchcard/mint-card')
    await connectWallet(page)
    await page.getByPlaceholder('Lucky Star').fill(`E2E ${c.coin}-${c.permit ? 'permit' : 'approve'}`)
    await selectCoinPicker(page, c.coin)
    await setPermit(page, c.permit, { required: true }) // waits for the (zeroed-allowance) toggle; throws if absent
    await page.getByPlaceholder('1.00').fill('1')
    await page.getByPlaceholder('1000', { exact: true }).fill('10')
    await page.getByLabel('Tier 1 prize').fill('1')
    await page.getByLabel('Tier 1 count').fill('9')
    await page.getByRole('button', { name: /issue scratchcard/i }).click()

    const tokenId = await waitForNewCard(before)
    lastTokenId = tokenId

    // ---- exact on-chain state ----
    const ov = await readCardOverview(tokenId)
    expect(ov.prizePool).toBe(9n * E18)      // getAmount(1×9) — misunit guard on the pool
    expect(ov.card.price).toBe(1n)           // stored WHOLE (not 1e18)
    expect(ov.card.quantity).toBe(10n)

    // ---- exact creator spend ----
    if (c.coin === 'GLC') {
      expect(await glcBalance(acct)).toBe(glc0 - 9n * E18)
      expect(await usdcBalance(acct)).toBe(usdc0)
    } else {
      expect(await usdcBalance(acct)).toBe(usdc0 - 9n * E6) // 6-dec!
      expect(await glcBalance(acct)).toBe(glc0)
    }
  }

  // Visible in manage-cards (creator enumeration) AND the buy-card explore list right after mint,
  // even UNBOUGHT (#8). The contract now registers cards at create time (totalCards) and buy-card
  // pages them via getCardOverviewsByStatus(Active,…), so a freshly-issued card shows immediately.
  await page.goto('/launch/scratchcard/manage-cards')
  await expect(page.getByText(new RegExp(`#${lastTokenId}\\b`)).first()).toBeVisible({ timeout: 20_000 })
  await page.goto('/launch/scratchcard/buy-card')
  await expect(page.getByText(new RegExp(`#${lastTokenId}\\b`)).first()).toBeVisible({ timeout: 20_000 })
})
