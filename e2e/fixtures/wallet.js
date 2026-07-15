// Playwright fixture that injects a headless EIP-1193 wallet backed by anvil.
//
// Why this shape:
//  - anvil's dev account #0 is unlocked, so forwarding eth_sendTransaction to the node
//    makes it sign + broadcast — no real MetaMask / private key handling in the browser.
//  - RPC is forwarded through a Node-side exposeFunction, NOT fetched from the browser:
//    `next dev` serves HTTPS, and a browser fetch to http://127.0.0.1:8545 is blocked as
//    mixed content. The Node side has no such restriction.
//  - The wallet is announced over EIP-6963 (and left on window.ethereum) so RainbowKit/wagmi
//    discover it.
//  - window.__E2E_ADDRESSES__ overrides the static address book for chain 31337 (see
//    src/app/launch/hooks/address.js), wiring the UI to this run's deployed contracts + GLC.
import { test as base, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { ANVIL_RPC, TEST_ACCOUNT, TEST_ACCOUNT_2 } from '../setup/chain.js'
import { ADDRESSES_PATH } from '../setup/deploy.js'
import { COVERAGE_ENABLED, collectCoverage } from '../setup/coverage.js'

const addresses = JSON.parse(readFileSync(ADDRESSES_PATH, 'utf8'))

export const test = base.extend({
  // Which anvil account the injected wallet connects as. Default #0 (owner/creator/investor);
  // buyer specs opt into #1 with `test.use({ account: TEST_ACCOUNT_2 })`. anvil unlocks both,
  // so forwarding eth_sendTransaction signs for whichever address is `from`.
  account: [TEST_ACCOUNT, { option: true }],

  context: async ({ context, account }, use) => {
    await context.exposeFunction('__anvilRpc', async (payload) => {
      const res = await fetch(ANVIL_RPC, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (process.env.E2E_DEBUG && (payload.method === 'eth_sendTransaction' || payload.method === 'eth_estimateGas' || json.error)) {
        console.log(`[rpc] ${payload.method}`, json.error ? `ERROR ${JSON.stringify(json.error)}` : `ok ${typeof json.result === 'string' ? json.result.slice(0, 14) : ''}`)
      }
      return json
    })

    await context.addInitScript(
      ({ account, override }) => {
        let id = 0
        const listeners = {}
        const provider = {
          isMetaMask: true,
          isConnected: () => true,
          request: async ({ method, params }) => {
            switch (method) {
              case 'eth_requestAccounts':
              case 'eth_accounts':
                return [account]
              case 'eth_chainId':
                return '0x7a69' // 31337
              case 'net_version':
                return '31337'
              case 'wallet_switchEthereumChain':
              case 'wallet_addEthereumChain':
                return null
            }
            const r = await window.__anvilRpc({ jsonrpc: '2.0', id: ++id, method, params: params || [] })
            if (r.error) throw Object.assign(new Error(r.error.message), { code: r.error.code })
            return r.result
          },
          on(event, cb) {
            ;(listeners[event] ||= []).push(cb)
            return provider
          },
          removeListener(event, cb) {
            listeners[event] = (listeners[event] || []).filter((f) => f !== cb)
            return provider
          },
        }
        window.ethereum = provider

        // EIP-6963 discovery
        const info = {
          uuid: '00000000-0000-0000-0000-0000000000e2',
          name: 'E2E Wallet',
          icon: 'data:image/svg+xml;base64,PHN2Zy8+',
          rdns: 'dev.greatlotto.e2e',
        }
        const announce = () =>
          window.dispatchEvent(
            new CustomEvent('eip6963:announceProvider', { detail: Object.freeze({ info, provider }) }),
          )
        window.addEventListener('eip6963:requestProvider', announce)
        announce()

        // Override the static address book for 31337 with this run's deployment.
        window.__E2E_ADDRESSES__ = override
      },
      {
        account,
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
    // Opt-in browser log forwarding for debugging selector / revert issues.
    if (process.env.E2E_DEBUG) {
      page.on('console', (m) => console.log(`[browser:${m.type()}]`, m.text()))
      page.on('pageerror', (e) => console.log('[pageerror]', e.message))
    }

    // Opt-in V8 code coverage (E2E_COVERAGE=1). Start BEFORE the test navigates; keep it
    // cumulative across the spec's route hops (resetOnNavigation:false), then hand the raw
    // list to monocart's shared cache. Chromium-only — the suite runs a single chromium project.
    //
    // reportAnonymousScripts:true is REQUIRED here: `next dev` uses webpack's eval-source-map,
    // so every module is an eval()'d anonymous script carrying its own inline (data-URI) source
    // map. Without this flag Playwright reports only the outer chunk files (no usable maps) and
    // monocart can't map coverage back to src/app/** — you'd get bundle-level noise instead.
    if (COVERAGE_ENABLED) {
      await page.coverage.startJSCoverage({ resetOnNavigation: false, reportAnonymousScripts: true })
    }

    // Harden navigation against `next dev` instability: on a long run the dev server can drop a
    // navigation mid-flight — page.goto then throws net::ERR_ABORTED ("maybe frame was detached"),
    // ERR_FAILED, or a connection error. These are transport-level flakes, not app failures.
    // Route pre-warming (warmup setup project) removes the cold-compile case; this covers the rest.
    const rawGoto = page.goto.bind(page)
    page.goto = async (url, options) => {
      // waitUntil:'commit' resolves the navigation as soon as the response commits — BEFORE the
      // load/hydration phase where a client-side redirect can detach the frame and abort a default
      // 'load' goto (the mid-run "frame was detached" flake). Specs auto-wait for real content via
      // expect(...).toBeVisible afterward, so returning at commit is safe.
      const opts = { waitUntil: 'commit', ...options }
      let lastErr
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          return await rawGoto(url, opts)
        } catch (err) {
          lastErr = err
          const msg = String(err?.message || err)
          const retriable = /ERR_ABORTED|ERR_FAILED|ERR_CONNECTION|ERR_NETWORK|frame was detached|interrupted by another navigation/i.test(msg)
          if (!retriable || attempt === 3) throw err
          // Node-side delay — NOT page.waitForTimeout: on a detached frame that would itself hang
          // until the test timeout, turning a fast nav flake into a 180s stall.
          await new Promise((r) => setTimeout(r, 1500))
        }
      }
      throw lastErr
    }

    await use(page)

    // Collect coverage defensively: a crashed page / monocart hiccup here must never turn an
    // otherwise-passing test red (matches the try/catch guard in global-teardown).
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
export { TEST_ACCOUNT, TEST_ACCOUNT_2 }
