// Playwright fixture for DISCONNECTED-wallet scenarios.
//
// Unlike fixtures/wallet.js, this injects NO EIP-1193 / EIP-6963 provider — so wagmi has
// nothing to auto-reconnect to and the UI stays in its "connect your wallet" state. It still:
//   - seeds window.__E2E_ADDRESSES__ (the chain-31337 address override read by
//     src/app/launch/hooks/address.js) so the buy pages resolve THIS run's contracts, and
//   - pins wagmi to chain 31337 via a persisted `wagmi.store` (connections empty), mirroring a
//     user who was on the hardhat chain and then disconnected.
//
// Without the chain pin the disconnected app would sit on the default chain (Arbitrum), where no
// ScratchCard is deployed → the scratchcard pages would render "contract not configured" instead
// of the real buy area. With it, useChainId()===31337 and the address book resolves.
import { test as base, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { ADDRESSES_PATH } from '../setup/deploy.js'
import { COVERAGE_ENABLED, collectCoverage } from '../setup/coverage.js'

const addresses = JSON.parse(readFileSync(ADDRESSES_PATH, 'utf8'))

export const test = base.extend({
  context: async ({ context }, use) => {
    await context.addInitScript(
      ({ chainId, override }) => {
        // Pin wagmi to chain 31337 while disconnected (no connections) so useChainId()===31337.
        // Runs before any page script on every navigation; the about:blank first init has no
        // storage for the origin, hence the try/catch — the real origin nav re-runs and sticks.
        try {
          window.localStorage.setItem(
            'wagmi.store',
            JSON.stringify({
              state: { connections: { __type: 'Map', value: [] }, chainId, current: null },
              version: 2,
            }),
          )
        } catch { /* opaque-origin first init: ignored, re-applied on the real navigation */ }
        window.__E2E_ADDRESSES__ = override
      },
      {
        chainId: addresses.chainId,
        override: {
          [addresses.chainId]: {
            payToken: addresses.payToken,
            contracts: addresses.contracts,
            entropy: addresses.entropy,
          },
        },
      },
    )

    await use(context)
  },
  page: async ({ page }, use) => {
    if (process.env.E2E_DEBUG) {
      page.on('console', (m) => console.log(`[browser:${m.type()}]`, m.text()))
      page.on('pageerror', (e) => console.log('[pageerror]', e.message))
    }

    if (COVERAGE_ENABLED) {
      await page.coverage.startJSCoverage({ resetOnNavigation: false, reportAnonymousScripts: true })
    }

    await use(page)

    if (COVERAGE_ENABLED) {
      try {
        const list = await page.coverage.stopJSCoverage()
        await collectCoverage(list)
      } catch (err) {
        console.error('[e2e] coverage collection failed for this test:', err)
      }
    }
  },
})

export { expect }
export { addresses }
