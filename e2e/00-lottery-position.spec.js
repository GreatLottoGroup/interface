// E2E (lottery #1): open an investment position, see its detail, and find it in the
// owner management list. Opens a LARGE principal (benefitCap = principal×130%) so later
// buy specs (02/03) accrue investor benefit without hitting the cap (keeps 05 non-flaky).
import { test, expect } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { addresses } from './fixtures/wallet.js'
import { positionCountOf, waitForNewPosition } from './helpers/position.js'
import { readPosition } from './helpers/onchain.js'

const PRINCIPAL = '100000' // 100k GLC — big enough that 02/03 buys never cap the benefit

test('open a position, view its detail, and see it in the management list', async ({ page }) => {
  const before = await positionCountOf()

  await page.goto('/launch/lottery/open-position')
  await connectWallet(page)

  // GLC is the only coin with a resolved local address → auto-selected. Deposit a large principal.
  await page.getByPlaceholder(/amount/i).fill(PRINCIPAL)
  await page.getByRole('button', { name: /open position/i }).click()

  // Discover the new position id on-chain (deposit auto-approves PrizePool then mints the NFT).
  const posId = await waitForNewPosition(before)
  expect(posId).not.toBeNull()

  // On-chain: principal recorded, position alive.
  const pos = await readPosition(posId)
  expect(pos.principal).toBeGreaterThan(0n)
  expect(pos.alive).toBe(true)

  // UI detail: the gallery now shows a card; open it → Claim/Redeem buttons exist.
  const card = page.getByRole('button', { name: new RegExp(`#${posId}\\b`) }).first()
  await expect(card).toBeVisible({ timeout: 20_000 })
  await card.click()
  await expect(page.getByText(/principal/i).first()).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('button', { name: /claim benefit/i })).toBeVisible()
  await expect(page.getByRole('button', { name: /redeem/i })).toBeVisible()

  // Management list (account == NEXT_PUBLIC_OWNER_ADDRESS → page renders).
  await page.goto('/launch/management/lottery')
  await page.getByPlaceholder(/owner address/i).fill(addresses.testAccount)
  await page.getByRole('button', { name: /load by owner/i }).click()
  await expect(page.getByText(new RegExp(`#${posId}\\b`)).first()).toBeVisible({ timeout: 20_000 })
})
