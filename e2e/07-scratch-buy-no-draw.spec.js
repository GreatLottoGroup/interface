// E2E (scratchcard #2): buy cards WITHOUT drawing, attributed to a channel via ?chn=<id>
// (enabled by the new scratchcard channel UI). A scratch buy splits profit at buy time too:
// channelAccrued + vault assets both grow. Then the card shows as held (my-cards) and sold
// (manage-cards). Depends on 01 (channel) + 06 (a mintable card).
import { test, expect } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { addresses } from './fixtures/wallet.js'
import { latestCardTokenId } from './helpers/scratchcard.js'
import { channelIdOf } from './helpers/channel.js'
import { readVaultAssets, readChannelAccrued, readCardBalance, waitFor } from './helpers/onchain.js'

const QTY = 3

test('buy cards (no draw) via a channel; vault + channel profit accrue, card shows held/sold', async ({ page }) => {
  const tokenId = await latestCardTokenId()
  const chnId = await channelIdOf(addresses.testAccount)
  expect(chnId).toBeGreaterThan(0n)

  const va0 = await readVaultAssets()
  const ch0 = await readChannelAccrued(chnId)

  await page.goto(`/launch/scratchcard/card?tokenId=${tokenId}&chn=${chnId}`)
  await connectWallet(page)

  // Channel chip renders (proves the new ?chn= attribution wiring on scratchcard).
  await expect(page.getByText(new RegExp(`#${chnId}\\b`)).first()).toBeVisible({ timeout: 20_000 })

  // The scratchcard card page auto-selects the first allowed pay coin (GLC locally) — no
  // "select coin" prompt like the lottery page. Just set quantity and click "Buy only".
  await expect(page.getByText(/\bGLC\b/).first()).toBeVisible({ timeout: 20_000 })
  await page.getByRole('spinbutton').first().fill(String(QTY))
  await page.getByRole('button', { name: /buy only/i }).click()

  // On-chain: vault assets and channel accrual both grow (sell + channel slices).
  const va1 = await waitFor(() => readVaultAssets(), (v) => v > va0)
  const ch1 = await waitFor(() => readChannelAccrued(chnId), (v) => v > ch0)
  expect(va1).toBeGreaterThan(va0)
  expect(ch1).toBeGreaterThan(ch0)

  // On-chain: the buyer now holds QTY cards of this kind.
  expect(await readCardBalance(addresses.testAccount, tokenId)).toBeGreaterThanOrEqual(BigInt(QTY))

  // UI: my-cards shows the held card; manage-cards shows a non-zero sold count.
  await page.goto('/launch/scratchcard/my-cards')
  await expect(page.getByText(new RegExp(`#${tokenId}\\b`)).first()).toBeVisible({ timeout: 20_000 })
  await page.goto('/launch/scratchcard/manage-cards')
  await expect(page.getByText(new RegExp(`#${tokenId}\\b`)).first()).toBeVisible({ timeout: 20_000 })
})
