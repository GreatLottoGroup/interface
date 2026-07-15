// E2E (scratchcard #18): DISPLAYED price / prize values must be the human whole-token amounts,
// NOT wei-scaled dust.
//
// Regression guard for the manage/explore display bug: card.price and award prizes are stored
// on-chain as WHOLE-TOKEN integers (the contract scales by 10**decimals internally at spend).
// Several display pages formatted them with the wei formatter (÷10**decimals), rendering a
// 13-token price as "0.000000000000000013". Storage was always correct — so 06-scratch-mint,
// which only reads back ON-CHAIN state, never caught it. This spec fills the gap: it asserts the
// RENDERED text on every page that shows a price / prize.
//
// Uses distinctive primes (price=13, top prize=77) so "13 USD" / "77 USD" can't collide with
// quantity/count values, and so the dust output ("0.0000…013") is unmistakably different.
import { test, expect, addresses } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { setPermit, selectCoinPicker } from './helpers/pay.js'
import { cardCountOf, waitForNewCard } from './helpers/scratchcard.js'
import { readCardOverview } from './helpers/onchain.js'

const PRICE = 13n
const TOP_PRIZE = 77n
// A decimal point followed by many zeros = the wei-scaled dust the bug produced. No legit
// whole-token amount on these pages (price / prize / pool are integers) ever matches this.
const DUST = /\.0{6,}/

test('displayed price / prize are human whole-token values, not wei dust', async ({ page }) => {
  const before = await cardCountOf()

  // ---- mint a card with distinctive values via the real UI ----
  await page.goto('/launch/scratchcard/mint-card')
  await connectWallet(page)
  await page.getByPlaceholder('Lucky Star').fill('E2E Display Values')
  await selectCoinPicker(page, 'GLC')
  await page.waitForTimeout(800) // let allowance/balance load so the permit toggle is present
  await setPermit(page, false)
  await page.getByPlaceholder('1.00').fill(PRICE.toString())          // price = 13
  await page.getByPlaceholder('1000', { exact: true }).fill('100')    // quantity = 100
  await page.getByLabel('Tier 1 prize').fill(TOP_PRIZE.toString())    // prize = 77
  await page.getByLabel('Tier 1 count').fill('3')                     // count = 3 (< quantity)
  await page.getByRole('button', { name: /issue scratchcard/i }).click()

  const tokenId = await waitForNewCard(before)

  // ---- storage sanity: the mint path still stores WHOLE tokens (proves this is a DISPLAY test) ----
  const ov = await readCardOverview(tokenId)
  expect(ov.card.price).toBe(PRICE)                 // 13, NOT 13e18
  expect(BigInt(ov.card.awards[0][0])).toBe(TOP_PRIZE)

  // Card has no payToken field → all these pages fall back to the "USD" coin label.

  // ---- 1) manage-cards LIST (creator enumeration) ----
  await page.goto('/launch/scratchcard/manage-cards')
  await expect(page.getByText(new RegExp(`#${tokenId}\\b`)).first()).toBeVisible()
  await expect(page.getByText('13 USD', { exact: true }).first()).toBeVisible()
  await expect(page.getByText(DUST)).toHaveCount(0)

  // ---- 2) manage-cards DETAIL (the reported screenshot page) ----
  // All amounts here now render via coinShow: PRICE is a "<coin>" chip (value + coin label in
  // adjacent spans → "13.00USD", 2-decimals, no separator); the awards-table prize is a fixed
  // "$" chip ("77.00$"). \s* tolerates the no-space split; 2 zeros is NOT wei dust (needs 6+).
  await page.goto(`/launch/scratchcard/manage-cards/detail/?tokenId=${tokenId}`)
  await expect(page.getByText(/^13\.00\s*USD$/).first()).toBeVisible() // PRICE metric (coinShow coin chip)
  await expect(page.getByRole('cell', { name: /^77\.00\s*\$$/ })).toBeVisible() // awards table prize ("$" chip)
  await expect(page.getByText(DUST)).toHaveCount(0)

  // ---- 3) buy-card EXPLORE (Active list, visible right after mint) ----
  await page.goto('/launch/scratchcard/buy-card')
  await expect(page.getByText(new RegExp(`#${tokenId}\\b`)).first()).toBeVisible()
  await expect(page.getByText('13 USD', { exact: true }).first()).toBeVisible()   // price
  await expect(page.getByText('77 USD', { exact: true }).first()).toBeVisible()   // top prize
  await expect(page.getByText(DUST)).toHaveCount(0)

  // ---- 4) buyer DETAIL (card/page.js — guard against the wei-dust regression) ----
  // Price/total here are intentionally shown in a FIXED "$" (decoupled from the selected pay
  // coin), rendered via coinShow → a "13.00$" chip (value + "$" in adjacent spans, no separator).
  // \s* tolerates the no-space split; "13.00" (2 zeros) is NOT wei dust (DUST needs 6+ zeros).
  // NB: no page-wide DUST check here — this page legitimately shows the tiny ETH entropy fee
  // ("0.0000…") via EntropyFeeHint. The positive price/prize assertions prove no dust instead.
  await page.goto(`/launch/scratchcard/card/?tokenId=${tokenId}`)
  await expect(page.getByText(/^13\.00\s*\$$/).first()).toBeVisible()             // unit price metric (coinShow "$" chip)
  await expect(page.getByRole('cell', { name: /^77\.00\s*\$$/ })).toBeVisible()   // awards table prize (coinShow "$" chip)
})
