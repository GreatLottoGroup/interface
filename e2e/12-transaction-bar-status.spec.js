// E2E (#12): TransactionBar + global toast two-phase state.
//
// Verifies that a contract write surfaces BOTH phases, not just success:
//   1. pending  — after the tx hash is obtained, before the receipt confirms
//   2. success  — after the receipt confirms
//
// Why this test exists: TransactionBar appeared to "only show after success". Root cause is
// NOT a write/state bug (useWrite writes the pending toast + pending transaction synchronously,
// BEFORE awaiting the receipt — see hooks/write.js and the unit test transactions.test.jsx).
// On local anvil the default automine confirms the tx in the same instant the hash returns, so
// the pending frame flashes by faster than a human notices. This test pins the tx in `pending`
// by turning anvil automine OFF, asserts the pending UI, then mines one block and asserts the
// success UI. A green run proves the pending UI works and the perceived issue is automine speed
// (an observation artifact), not a functional defect — so no product code is changed.
//
// Entry point: management → mint test coin (`mintFor`). Chosen because it is a single write
// with no approve prerequisite and is REPEATABLE (test coin mints unbounded), so it stays a
// guaranteed success even when run against a reused snapshot. The test account is anvil #0
// (the deployer / owner), so the owner-gated mint page is reachable.
import { test, expect } from './fixtures/wallet.js'
import { connectWallet } from './helpers/connect.js'
import { ANVIL_RPC, TEST_ACCOUNT } from './setup/chain.js'

async function anvilRpc(method, params = []) {
  const res = await fetch(ANVIL_RPC, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  const json = await res.json()
  if (json.error) throw new Error(`${method} failed: ${JSON.stringify(json.error)}`)
  return json.result
}

test('transaction shows pending (toast + bar) on submit, then success after confirm', async ({ page }) => {
  await page.goto('/launch/management/minttestcoin')
  await connectWallet(page)

  // Fill the mint form: a valid address + a positive amount (mintExecute guards amt>0 && isAddress).
  // The page renders two rows (Mint card then Burn card) sharing the same placeholders; the Mint
  // row is first in the DOM, so .first() targets it.
  await page.getByPlaceholder(/to address/i).first().fill(TEST_ACCOUNT)
  await page.getByPlaceholder(/amount/i).first().fill('1')

  // Pin the tx in mempool so the pending phase is observable instead of flashing past.
  await anvilRpc('anvil_setAutomine', [false])
  try {
    // The TransactionBar trigger is the header button with aria-label="Transactions"
    // (a standalone transaction-list entry; chain identity now lives in the official
    // RainbowKit ConnectButton, not here).
    const txBarTrigger = page.getByRole('button', { name: 'Transactions', exact: true })

    await page.getByRole('button', { name: /^mint$/i }).click()

    // ---- Phase 1: pending ----
    // pending toast (sticky; AUTO_HIDE_MS.pending = 0) with its "Waiting for confirmation" subtitle.
    await expect(page.getByText(/waiting for confirmation/i)).toBeVisible({ timeout: 20_000 })
    // TransactionBar trigger shows the pending red dot.
    await expect(page.getByLabel(/pending transactions/i)).toBeVisible({ timeout: 20_000 })

    // Open the bar (desktop → Popover) and confirm the row is listed as pending.
    await txBarTrigger.click()
    await expect(page.getByText(/your transactions/i)).toBeVisible({ timeout: 10_000 })
    await expect(page.getByText(/^pending$/i).first()).toBeVisible()
    await expect(page.getByText(/mintFor/i).first()).toBeVisible()
    await page.keyboard.press('Escape')

    // ---- Mine one block → confirm ----
    await anvilRpc('evm_mine', [])

    // ---- Phase 2: success ----
    await expect(page.getByText(/transaction confirmed/i)).toBeVisible({ timeout: 20_000 })
    await expect(page.getByLabel(/pending transactions/i)).toBeHidden({ timeout: 20_000 })

    // Reopen the bar: the row is now success.
    await txBarTrigger.click()
    await expect(page.getByText(/your transactions/i)).toBeVisible({ timeout: 10_000 })
    await expect(page.getByText(/^success$/i).first()).toBeVisible({ timeout: 10_000 })
  } finally {
    // Restore automine so the shared anvil isn't left frozen for subsequent specs.
    await anvilRpc('anvil_setAutomine', [true])
  }
})
