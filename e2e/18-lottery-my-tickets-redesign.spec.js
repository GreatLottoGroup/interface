// E2E (my-tickets redesign): the lottery ticket-list page renders each ticket as an NFT card with
// a 3-state status, and every on-page NUMBER/STATE is cross-checked against the on-chain truth
// (read via viem) — not just "something changed". Runs LAST (buyer #1 already holds tickets from
// 02/03/03b, and 00's positions fund the pool so wins pay out with no debt). Assertions are scoped
// to the specific tokenIds this spec creates (the chain is shared/accumulated), via data-token-id.
import { test, expect, addresses, TEST_ACCOUNT_2 } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import {
  twoFrontWinNumbers, losingNumbers, issueLottoTicketViem, requestDrawViem, readLottoTicket,
} from './helpers/lotto.js'
import {
  fulfillDraw, revealSeq, getRequestSeq, markCallbackFailed, waitForRetriedSeq, currentBlock,
} from './helpers/mockReveal.js'

test.use({ account: TEST_ACCOUNT_2 })

const E18 = 10n ** 18n
const card = (page, tokenId) => page.locator(`[data-testid="ticket-card"][data-token-id="${tokenId}"]`)

async function openMyTickets(page) {
  await page.goto('/launch/lottery/my-tickets')
  await connectWallet(page)
}

test('待开奖 + NFT: a held (undrawn) ticket shows an NFT image and the draw action', async ({ page }) => {
  const tokenId = await issueLottoTicketViem(losingNumbers()) // held, not drawn
  const chain = await readLottoTicket(tokenId)

  await openMyTickets(page)
  const c = card(page, tokenId)
  await expect(c).toBeVisible({ timeout: 30_000 })
  await expect(c.getByTestId('ticket-status')).toHaveText('Waiting')
  await expect(c.getByTestId('ticket-action-draw')).toBeVisible()
  await expect(c.getByTestId('ticket-drawn-numbers')).toHaveCount(0)
  // NFT image present, src is the on-chain SVG data URI.
  const img = c.getByTestId('ticket-nft-image').locator('img')
  await expect(img).toBeVisible({ timeout: 30_000 })
  expect(await img.getAttribute('src')).toMatch(/^data:image\/svg\+xml;base64,.+/)
  // count/multiple reflect the chain — labelled meta ("Multiple: N · Count: N"), value coloured.
  await expect(c).toContainText(`Multiple: ${Number(chain.multiple)}`)
  await expect(c).toContainText(`Count: ${Number(chain.count)}`)
})

test('全状态迁移: draw → 开奖中 → 已开奖 with drawn numbers matching chain', async ({ page }) => {
  const tokenId = await issueLottoTicketViem(losingNumbers())

  await openMyTickets(page)
  const c = card(page, tokenId)
  await expect(c).toBeVisible({ timeout: 30_000 })
  await expect(c.getByTestId('ticket-status')).toHaveText('Waiting')

  // UI-initiated draw (seeds the watcher's localStorage entry — required for the auto-refresh path).
  const fromBlock = await currentBlock()
  await c.getByTestId('ticket-action-draw').click()
  await expect(c.getByTestId('ticket-status')).toHaveText('Drawing', { timeout: 30_000 })
  // 规则 a: a draw initiated from the all tab does NOT switch the active tab.
  await expect(page.getByTestId('ticket-filter-all')).toHaveAttribute('aria-selected', 'true')

  // Fulfil the Pyth callback; the page auto-refreshes on the drawn transition (no manual reload).
  await fulfillDraw({ flow: 'lottery', fromBlock })
  await expect(c.getByTestId('ticket-status')).toHaveText('Drawn', { timeout: 40_000 })
  // 规则 a: callback completion likewise leaves the all tab active (never jumps to drawn).
  await expect(page.getByTestId('ticket-filter-all')).toHaveAttribute('aria-selected', 'true')

  // Drawn numbers on the page == on-chain drawNumber (per ball, in array order).
  const chain = await readLottoTicket(tokenId)
  const expected = Array.from(chain.drawNumber).map((n) => String(Number(n)))
  await expect(c.getByTestId('drawn-ball')).toHaveText(expected)
})

test('中奖金额: a winning ticket shows the exact on-chain prize (1 GLC)', async ({ page }) => {
  const tokenId = await issueLottoTicketViem(twoFrontWinNumbers()) // 2-front → 1 GLC vs fixed seed
  const seq = await requestDrawViem(tokenId)
  await revealSeq({ flow: 'lottery', seq })

  const chain = await readLottoTicket(tokenId)
  expect(chain.normalAward).toBe(1n * E18) // deterministic tier (sanity)

  await openMyTickets(page)
  const c = card(page, tokenId)
  await expect(c).toBeVisible({ timeout: 30_000 })
  await expect(c.getByTestId('ticket-status')).toHaveText('Drawn')
  await expect(c.getByTestId('ticket-award')).toHaveText('1 GLC') // UI == chain, whole-GLC, no dust
})

test('未中奖: a losing drawn ticket shows no prize', async ({ page }) => {
  const tokenId = await issueLottoTicketViem(losingNumbers())
  const seq = await requestDrawViem(tokenId)
  await revealSeq({ flow: 'lottery', seq })

  await openMyTickets(page)
  const c = card(page, tokenId)
  await expect(c).toBeVisible({ timeout: 30_000 })
  await expect(c.getByTestId('ticket-status')).toHaveText('Drawn')
  await expect(c.getByTestId('ticket-award')).toHaveCount(0)
  await expect(c.getByTestId('ticket-top-bonus')).toHaveCount(0)
})

test('NFT 放大: clicking the image opens the lightbox; Escape closes it', async ({ page }) => {
  const tokenId = await issueLottoTicketViem(losingNumbers())
  await openMyTickets(page)
  const c = card(page, tokenId)
  await expect(c.getByTestId('ticket-nft-image')).toBeVisible({ timeout: 30_000 })

  await c.getByTestId('ticket-nft-image').click()
  await expect(page.getByTestId('nft-lightbox')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('nft-lightbox')).toHaveCount(0)
})

test('筛选 Tab: pending / drawing / drawn tabs scope to the right tickets', async ({ page }) => {
  const pending = await issueLottoTicketViem(losingNumbers())          // None
  const inflight = await issueLottoTicketViem(losingNumbers())
  await requestDrawViem(inflight)                                       // Requested (no reveal)
  const drawn = await issueLottoTicketViem(losingNumbers())
  const drawnSeq = await requestDrawViem(drawn)
  await revealSeq({ flow: 'lottery', seq: drawnSeq })                   // Drawn

  await openMyTickets(page)
  await expect(card(page, pending)).toBeVisible({ timeout: 30_000 })

  await page.getByTestId('ticket-filter-pending').click()
  await expect(card(page, pending)).toBeVisible()
  await expect(card(page, inflight)).toHaveCount(0)
  await expect(card(page, drawn)).toHaveCount(0)

  await page.getByTestId('ticket-filter-drawing').click()
  await expect(card(page, inflight)).toBeVisible()
  await expect(card(page, pending)).toHaveCount(0)
  await expect(card(page, drawn)).toHaveCount(0)

  await page.getByTestId('ticket-filter-drawn').click()
  await expect(card(page, drawn)).toBeVisible()
  await expect(card(page, pending)).toHaveCount(0)
  await expect(card(page, inflight)).toHaveCount(0)
})

// Auto-switch (mirrors scratchcard 08/09): from the 待开奖 tab a UI draw jumps to 开奖中 (rule b),
// and the Pyth callback (this being the only/last in-flight draw) jumps 开奖中 → 已开奖 (rule c).
// (The all-tab-does-not-switch case — rule a — is asserted in the 全状态迁移 test above.)
test('自动跳转: 待开奖 tab 发起开奖跳 开奖中，回调完成跳 已开奖', async ({ page }) => {
  const tokenId = await issueLottoTicketViem(losingNumbers()) // held, on-chain None

  await openMyTickets(page)
  const c = card(page, tokenId)
  await expect(c).toBeVisible({ timeout: 30_000 })

  // 规则 b: on the 待开奖 tab, a UI-initiated draw auto-switches to 开奖中.
  await page.getByTestId('ticket-filter-pending').click()
  await expect(page.getByTestId('ticket-filter-pending')).toHaveAttribute('aria-selected', 'true')
  const fromBlock = await currentBlock()
  await c.getByTestId('ticket-action-draw').click()
  await expect(page.getByTestId('ticket-filter-drawing')).toHaveAttribute('aria-selected', 'true', { timeout: 30_000 })
  await expect(c.getByTestId('ticket-status')).toHaveText('Drawing', { timeout: 30_000 })

  // 规则 c: still on 开奖中, fulfilling the callback (last in-flight draw) auto-switches to 已开奖.
  await fulfillDraw({ flow: 'lottery', fromBlock })
  await expect(page.getByTestId('ticket-filter-drawn')).toHaveAttribute('aria-selected', 'true', { timeout: 40_000 })
  await expect(c.getByTestId('ticket-status')).toHaveText('Drawn', { timeout: 40_000 })
})

// SKIPPED — lottery `recoverable` is not reachable in the LOCAL e2e deploy: the interface address
// book has a single `entropy.entropyAddress`, which the two-mock local deploy wires to the SCRATCHCARD
// MockEntropy (mockEntropy.scratchcard), while markCallbackFailed({flow:'lottery'}) writes to the
// separate mockEntropy.core. So the lottery watcher reads callbackStatus from the wrong mock and never
// classifies recoverable. (Normal draw/reveal works — it reads the GreatLotto contract's events, not
// entropy.) In production both products share ONE Pyth Entropy, so the single slot is correct there.
// The retry UI + recoverable classification are unit-covered (TicketCard.test.jsx / ticketStatus.test.js),
// and the SHARED retry machinery is e2e-validated end-to-end by scratchcard's 16-retry-recovery.spec.js.
test.skip('重试/recoverable: a failed callback surfaces Re-draw, which recovers the draw', async ({ page }) => {
  const tokenId = await issueLottoTicketViem(losingNumbers())

  await openMyTickets(page)
  const c = card(page, tokenId)
  await expect(c).toBeVisible({ timeout: 30_000 })

  // UI-initiated draw so the watcher (localStorage) can classify recoverable after markCallbackFailed.
  const fromBlock = await currentBlock()
  await c.getByTestId('ticket-action-draw').click()
  // Wait until the draw handler has finished (card → 开奖中): this guarantees
  // persistPendingFromReceipt has written the pending entry to localStorage BEFORE we reload —
  // otherwise the reload races the write and the watcher has nothing to classify as recoverable.
  await expect(c.getByTestId('ticket-status')).toHaveText('Drawing', { timeout: 30_000 })
  const seq = await getRequestSeq({ flow: 'lottery', fromBlock })
  await markCallbackFailed({ flow: 'lottery', seq })

  await page.reload()
  await connectWallet(page)
  const c2 = card(page, tokenId)
  await expect(c2.getByTestId('ticket-status')).toHaveText('Drawing', { timeout: 30_000 })
  await expect(c2.getByTestId('ticket-action-retry')).toBeVisible({ timeout: 30_000 })
  await expect(c2.getByTestId('ticket-action-reveal')).toBeVisible() // presence only (Fortuna absent locally)

  // Re-draw is two-step: open confirm, then confirm.
  await c2.getByTestId('ticket-action-retry').click()
  const fromBlock2 = await currentBlock()
  await c2.getByTestId('ticket-action-retry-confirm').click()

  const newSeq = await waitForRetriedSeq({ fromBlock: fromBlock2, contractAddress: addresses.contracts.GreatLottoContractAddress })
  await revealSeq({ flow: 'lottery', seq: newSeq })

  await page.reload()
  await connectWallet(page)
  await expect(card(page, tokenId).getByTestId('ticket-status')).toHaveText('Drawn', { timeout: 40_000 })
})

// Regression (the manual-testing bug this suite originally missed): a STALE / orphaned pending entry
// in localStorage — e.g. a local anvil reset leaves one behind, since the bucket is keyed by
// chainId+address with no TTL — must NOT mask a fresh None ticket as 开奖中 and hide its draw button.
// The watcher classifies a non-existent on-chain request as 'unknown'; that must resolve to 待开奖.
test('stale localStorage pending entry does not hide the draw button on a None ticket', async ({ page }) => {
  const tokenId = await issueLottoTicketViem(losingNumbers()) // fresh, on-chain None
  // Seed a bogus pending entry (a seq that never existed on-chain → watcher → 'unknown') BEFORE the
  // app mounts, exactly as a leftover from a previous chain incarnation would appear.
  const key = `lottery:pending:31337:${TEST_ACCOUNT_2.toLowerCase()}`
  const entry = JSON.stringify([{
    seq: '999999999', tokenId: tokenId.toString(),
    requestedAt: 1_000_000_000, userRandomNumber: `0x${'11'.repeat(32)}`,
  }])
  await page.addInitScript(([k, v]) => { window.localStorage.setItem(k, v) }, [key, entry])

  await openMyTickets(page)
  const c = card(page, tokenId)
  await expect(c).toBeVisible({ timeout: 30_000 })
  // Must be 待开奖 with a usable draw action — NOT stuck 开奖中 from the stale entry.
  await expect(c.getByTestId('ticket-status')).toHaveText('Waiting')
  await expect(c.getByTestId('ticket-action-draw')).toBeVisible()
})
