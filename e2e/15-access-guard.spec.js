// E2E (#D.14, access control): the management pages are owner-gated by ManagementTemplate
// (isOwner vs NEXT_PUBLIC_OWNER_ADDRESS). A NON-owner (#1) must see the "Owner only" guard, not
// the management UI. (Real authority is enforced on-chain; this verifies the UI gate.)
import { test, expect, TEST_ACCOUNT_2 } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'

test.use({ account: TEST_ACCOUNT_2 }) // #1 is NOT the owner (#0)

test('non-owner is blocked from the management pages', async ({ page }) => {
  for (const path of ['/launch/management/lottery', '/launch/management/scratchcard', '/launch/management/channel']) {
    await page.goto(path)
    await connectWallet(page)
    // The owner-only guard renders instead of the management content.
    await expect(page.getByText(/owner only/i).first()).toBeVisible({ timeout: 20_000 })
    // And the owner-only controls must NOT render (e.g. the "load by owner" lottery control).
    await expect(page.getByPlaceholder(/owner address/i)).toHaveCount(0)
  }
})
