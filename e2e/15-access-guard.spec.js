// E2E (#D.14, access control): the management pages are owner-gated by ManagementTemplate
// (isOwner vs NEXT_PUBLIC_OWNER_ADDRESS). A NON-owner (#1) must see the "Owner only" guard, not
// the management UI. (Real authority is enforced on-chain; this verifies the UI gate.)
import { test, expect, TEST_ACCOUNT_2 } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'

test.use({ account: TEST_ACCOUNT_2 }) // #1 is NOT the owner (#0)

// Each page paired with the DISTINCTIVE title of its own owner-only content (Management.*.title in
// messages/en.json). Asserting a page's OWN content is absent is meaningful; the old code checked
// the lottery-only "Investment Positions" string for all three, so it was vacuously true on the
// scratchcard/channel pages (they never render that string even to the owner).
const PAGES = [
  { path: '/launch/management/lottery',     content: /investment positions/i },
  { path: '/launch/management/scratchcard', content: /paused \/ stopped cards/i },
  { path: '/launch/management/channel',     content: /sales channels/i },
]

test('non-owner is blocked from the management pages', async ({ page }) => {
  for (const { path, content } of PAGES) {
    await page.goto(path)
    await connectWallet(page)
    // The owner-only guard renders instead of the management content.
    await expect(page.getByText(/owner only/i).first()).toBeVisible({ timeout: 20_000 })
    // And THIS page's own owner-only content must NOT render.
    await expect(page.getByText(content)).toHaveCount(0)
  }
})
