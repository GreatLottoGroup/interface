// E2E (#19): channel attribution survives client-side navigation, and the buy-page tag
// matches the channel the purchase actually credits (display ↔ on-chain parity).
//
// The bug this guards: `?chn=<id>` used to live only in the URL. In-app `<Link>` nav
// (buy-card catalog → card detail) drops the query, so attribution was lost and the
// purchase credited nobody. The persistence layer keeps it via localStorage, so the tag
// stays and the channel is still credited after the hop.
//
// Depends on 01 (channel registered, #0) + 06/07 (cards bought → discoverable in buy-card).
import { test, expect, addresses, TEST_ACCOUNT_2 } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { selectCoin, setPermit, setDrawImmediately } from './helpers/pay.js'
import { channelIdOf, ensureChannelRegistered } from './helpers/channel.js'
import { readChannelAccrued, readScratchChannelRate, readCardOverview, waitFor } from './helpers/onchain.js'

const E18 = 10n ** 18n

test.describe('promo links (channel owner = #0)', () => {
  test('my channel shows copyable promo links that carry ?chn=<id>', async ({ page }) => {
    const chnId = await ensureChannelRegistered()
    expect(chnId).toBeGreaterThan(0n)

    await page.goto('/launch/channel')
    await connectWallet(page)

    // Each promo link is a readonly input carrying the channel's ?chn, with a copy button.
    await expect(page.getByTestId('promo-link-home')).toHaveValue(new RegExp(`\\?chn=${chnId}$`), { timeout: 20_000 })
    await expect(page.getByTestId('promo-link-lottery')).toHaveValue(new RegExp(`/launch/lottery/buy-ticket\\?chn=${chnId}$`))
    await expect(page.getByTestId('promo-link-scratchcard')).toHaveValue(new RegExp(`/launch/scratchcard/buy-card\\?chn=${chnId}$`))
    await expect(page.getByTestId('promo-copy-home')).toBeVisible()
    await expect(page.getByTestId('promo-copy-lottery')).toBeVisible()
    await expect(page.getByTestId('promo-copy-scratchcard')).toBeVisible()
  })
})

test.describe('attribution persistence (buyer = #1)', () => {
  test.use({ account: TEST_ACCOUNT_2 })

  test('client-side Link hop drops ?chn from the URL but attribution + tag persist', async ({ page }) => {
    const chnId = await channelIdOf(addresses.testAccount)
    expect(chnId).toBeGreaterThan(0n)

    // Land on the catalog WITH ?chn (captured to localStorage by the provider).
    await page.goto(`/launch/scratchcard/buy-card?chn=${chnId}`)
    await connectWallet(page)

    // Click a real card <Link> — client-side SPA nav to the detail page, whose href has NO chn.
    const cardLink = page.locator('a[href*="/scratchcard/card/?tokenId="]').first()
    await expect(cardLink).toBeVisible({ timeout: 20_000 })
    const href = await cardLink.getAttribute('href')
    const tokenId = href.match(/tokenId=(\d+)/)[1]
    await cardLink.click()

    // URL is the detail page and carries NO chn (proves we exercised the lossy hop)…
    await expect(page).toHaveURL(new RegExp(`tokenId=${tokenId}`), { timeout: 20_000 })
    expect(page.url()).not.toContain('chn=')

    // …yet the de-emphasized tag still shows the attributed channel (persisted, not from URL).
    const tag = page.getByTestId('channel-tag')
    await expect(tag).toBeVisible({ timeout: 20_000 })
    await expect(tag).toContainText(`#${chnId}`)

    // Display ↔ chain parity: buying credits THAT channel by the EXACT cut (attribution survived
    // the hop). qty 1 → amountByCoin = card.price × 1e18. Read the ACTUAL card price — the catalog's
    // first card is not necessarily price 1 (e.g. 18-scratch mints a price-13 card that also lists
    // here), so a hardcoded price-1 cut is wrong. cut = amount × channelRate‰ (contract integer floor).
    const price = BigInt((await readCardOverview(BigInt(tokenId))).card.price)
    const cut = (price * E18 * BigInt(await readScratchChannelRate())) / 1000n
    const ch0 = await readChannelAccrued(chnId)
    await selectCoin(page, 'GLC')
    await page.waitForTimeout(600)
    await setPermit(page, false)
    await setDrawImmediately(page, false)
    await page.getByRole('spinbutton').first().fill('1')
    const buyBtn = page.getByRole('button', { name: /^buy card( × \d+)?$/i })
    await expect(buyBtn).toBeEnabled({ timeout: 20_000 })
    await buyBtn.click()
    await waitFor(() => readChannelAccrued(chnId), (v) => v === ch0 + cut, { timeoutMs: 30_000, label: 'channel accrual after Link-nav buy' })
    expect(await readChannelAccrued(chnId)).toBe(ch0 + cut) // exact cut, not just "increased"
  })

  test('organic traffic (no chn, cleared storage) shows no tag', async ({ page }) => {
    // Establish origin, then clear any persisted attribution from prior specs.
    await page.goto('/launch/scratchcard/buy-card')
    await page.evaluate(() => window.localStorage.removeItem('channel-attribution'))

    const cardLink = page.locator('a[href*="/scratchcard/card/?tokenId="]').first()
    await expect(cardLink).toBeVisible({ timeout: 20_000 })
    await cardLink.click()
    await connectWallet(page)

    // Buy UI resolved but no channel attributed → tag absent (zero chrome for organic visitors).
    await expect(page.getByRole('button', { name: /buy & draw/i })).toBeVisible({ timeout: 20_000 })
    await expect(page.getByTestId('channel-tag')).toHaveCount(0)
  })
})
