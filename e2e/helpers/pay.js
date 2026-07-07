// Payment-method matrix primitives shared by the buy/issue/deposit specs.
//
// The 4 combos = {GLC, USDC} × {approve, permit}. Coin is chosen with each page's own picker;
// approve-vs-permit is the shared "Use Permit" checkbox added in Part E (PermitToggle / the
// inline toggle on open-position). These primitives keep the specs declarative.

// Toggle the shared "Use Permit" checkbox to `on`. No-op if the page has no such control.
// checked  → EIP-2612 permit path (no separate approve tx)
// unchecked → plain ERC20 approve path
export async function setPermit(page, on) {
  const cb = page.locator('label', { hasText: /use permit/i }).getByRole('checkbox')
  if ((await cb.count()) === 0) return
  const box = cb.first()
  if ((await box.isChecked()) !== on) await box.click()
}

// Toggle the lottery buy-ticket "Draw immediately after issue" checkbox (distinct label from the
// permit toggle, so both are unambiguous now that the page has two checkboxes).
export async function setDrawImmediately(page, on) {
  const cb = page.locator('label', { hasText: /draw immediately/i }).getByRole('checkbox')
  const box = cb.first()
  if ((await box.isChecked()) !== on) await box.click()
}

// Select a pay coin via the shared CoinPicker. The stable data-testid trigger works whether the
// picker currently shows the "Select coin" placeholder or an already-selected coin name (which is
// why role-name selectors broke on re-selection). Used by lottery buy, scratch mint, scratch card.
export async function selectCoin(page, name) {
  await page.getByTestId('coin-picker').first().click()
  // Pick the option INSIDE the open sheet (dialog) — the trigger also shows the coin name once
  // selected, so an unscoped role-name match hits two elements (strict-mode violation).
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(`\\b${name}\\b`) }).first().click()
}
// Back-compat aliases (older specs import these names).
export const selectCoinLottery = selectCoin
export const selectCoinPicker = selectCoin

// The 4-combo matrix as data; specs iterate it (often via test.describe or a loop).
export const PAY_MATRIX = [
  { coin: 'GLC', permit: false, label: 'GLC+approve' },
  { coin: 'GLC', permit: true, label: 'GLC+permit' },
  { coin: 'USDC', permit: false, label: 'USDC+approve' },
  { coin: 'USDC', permit: true, label: 'USDC+permit' },
]
