// E2E (scratch #20): creator sale-earnings — push→pull.
// (A) A buy credits the creator ledger by the EXACT net (channel/sales fees deducted with the
//     same integer floors as the contract), the creator's own GLC is untouched (no push), and
//     the net is retained inside the PrizePool.
// (B) The creator withdraws from the manage-cards detail UI → exact 1:1 conservation on-chain
//     + page-display assertions (pending → 0, withdrawn += net) — the latter catches pure
//     display bugs a chain-only readback would miss.
import { formatUnits } from 'viem'
import { test, expect, addresses } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { mintCardViem, buyCardViem } from './helpers/scratchcard.js'
import { TEST_ACCOUNT_2 } from './setup/chain.js'
import {
  glcBalance, mintGLC, waitFor,
  readCreatorAccrued, readCreatorPending, readCreatorWithdrawn,
  readScratchChannelRate, readScratchSellRate,
} from './helpers/onchain.js'

// The creator-earnings cells render via coinShow `glc()`: a 2-decimal, thousands-grouped value
// span immediately followed by a "GLC" name span (no separator) → textContent "4.50GLC".
// Mirror that exactly so toHaveText matches the rendered chip.
function glcChipText(wei) {
  const [int, dec] = Number(formatUnits(wei, 18)).toFixed(2).split('.')
  return `${int.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${dec}GLC`
}

test('creator earnings: buy credits exact net (creator unpaid), then UI withdraw 1:1', async ({ page }) => {
  const creator = addresses.testAccount // connected wallet (#0) == card creator
  const pool = addresses.contracts.ScratchCardPrizePoolContractAddress

  // --- setup: creator (#0) issues a fresh card ---
  const price = 1n
  const tokenId = await mintCardViem({ price, quantity: 10n, awards: [[1n, 9n]], name: 'E2E earnings card' })

  // fund the independent buyer (#1) with GLC so the creator's balance stays isolated
  await mintGLC(TEST_ACCOUNT_2, 1000n * 10n ** 18n)

  const buyQty = 5n
  // snapshot AFTER issue, BEFORE buy
  const accrued0 = await readCreatorAccrued(tokenId)
  const pending0 = await readCreatorPending(tokenId)
  const creatorBal0 = await glcBalance(creator)
  const pool0 = await glcBalance(pool)

  // ---------- (A) buy as #1 → exact creator-ledger credit ----------
  await buyCardViem({ tokenId, quantity: buyQty, channelId: 0n })

  // expected net = A - floor(A*ch/1000) - floor(A*sell/1000), A = getAmount(price*qty) = price*qty*1e18
  const chRate = BigInt(await readScratchChannelRate())
  const sellRate = BigInt(await readScratchSellRate())
  const A = price * buyQty * 10n ** 18n
  const net = A - (A * chRate) / 1000n - (A * sellRate) / 1000n
  expect(net).toBeGreaterThan(0n)

  expect(await readCreatorAccrued(tokenId)).toBe(accrued0 + net) // exact accrual
  expect(await readCreatorPending(tokenId)).toBe(pending0 + net) // exact pending
  expect(await glcBalance(creator)).toBe(creatorBal0)            // creator NOT paid on buy
  expect(await glcBalance(pool)).toBe(pool0 + net)               // net retained in the pool

  // ---------- (B) creator withdraws via the detail UI ----------
  const withdrawn0 = await readCreatorWithdrawn(tokenId)
  const bal0 = await glcBalance(creator)

  await page.goto(`/launch/scratchcard/manage-cards/detail/?tokenId=${tokenId.toString()}`)
  await connectWallet(page)

  // display: pending shows the exact net as a coinShow GLC chip (2-decimals, no wei/dust)
  const pendingCell = page.getByTestId('creator-pending')
  await expect(pendingCell).toBeVisible({ timeout: 20_000 })
  await expect(pendingCell).toHaveText(glcChipText(net))

  const withdrawBtn = page.getByTestId('creator-withdraw-btn')
  await expect(withdrawBtn).toBeEnabled({ timeout: 20_000 })
  await withdrawBtn.click()

  // on-chain 1:1 conservation
  await waitFor(() => readCreatorPending(tokenId), (v) => v === 0n, { timeoutMs: 30_000, label: 'creator pending drain' })
  expect(await readCreatorWithdrawn(tokenId)).toBe(withdrawn0 + net)
  expect(await glcBalance(creator)).toBe(bal0 + net)  // creator receives exactly net
  expect(await glcBalance(pool)).toBe(pool0)          // net paid out → pool back to pre-buy

  // page-display after reload: pending zeroed, withdrawn reflects the drained net
  await page.reload()
  await connectWallet(page)
  const pendingCell2 = page.getByTestId('creator-pending')
  await expect(pendingCell2).toBeVisible({ timeout: 20_000 })
  await expect(pendingCell2).toHaveText(glcChipText(0n))
  await expect(page.getByTestId('creator-withdrawn')).toHaveText(glcChipText(withdrawn0 + net))
})
