import { expect } from '@playwright/test'

// Ensure the injected E2E wallet is connected.
//
// wagmi/RainbowKit auto-reconnects to our injected EIP-6963 provider on load (it answers
// eth_accounts immediately), so usually the header already shows the address chip and there's
// nothing to click. We only drive the RainbowKit modal if auto-connect didn't happen.
// Truncated address shown when connected. RainbowKit's formatAddress yields
// "0x" + 2 hex + "…" + 4 hex (e.g. "0xf3…2266") — only 2 hex chars after 0x,
// unlike ConnectKit's 4 ("0xf39F…2266"). Match 2+ hex so both formats pass.
const ADDRESS_CHIP = /0x[0-9a-fA-F]{2}/

export async function connectWallet(page) {
  // Fast path: wagmi auto-reconnects to the injected provider. First navigation to a
  // route triggers a cold dev compile, so give it room before falling back to the modal.
  const chip = page.getByRole('button', { name: ADDRESS_CHIP })
  try {
    await expect(chip.first()).toBeVisible({ timeout: 30_000 })
    return
  } catch {
    /* fall through to manual connect */
  }

  const connectBtn = page.getByRole('button', { name: /connect wallet/i }).first()
  await expect(connectBtn).toBeVisible({ timeout: 15_000 })
  await connectBtn.click()
  await page.getByText(/e2e wallet|metamask|injected|browser wallet/i).first().click({ timeout: 15_000 })
  await expect(chip.first()).toBeVisible({ timeout: 20_000 })
}
