// Playwright config for core-flow E2E. See doc/e2e-core-flows-plan.md.
//
// The dev server is served over HTTP (not the usual `--experimental-https`): the app talks to
// anvil at http://127.0.0.1:8545 via wagmi's transport AND our injected wallet, and an HTTPS
// page making those http calls would be blocked as mixed content. HTTP sidesteps that entirely.
const { defineConfig, devices } = require('@playwright/test')

module.exports = defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.js',
  // The flows share one anvil + one dev server and mutate chain state, so run serially.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  // Per-test ceiling. Headroom for a COLD `next dev` compile: the first `/launch/*` navigation
  // compiles the whole launch shell (wagmi/rainbowkit/walletconnect) on demand, which alone can
  // approach 2 min on a cold machine — a single-spec run would otherwise spuriously time out.
  // For fast iterative runs, pre-warm with `pnpm e2e:fast <spec>` (compiles routes first, ~25-40s).
  timeout: 180_000,
  expect: { timeout: 20_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  globalSetup: './e2e/setup/global-setup.js',
  globalTeardown: './e2e/setup/global-teardown.js',
  use: {
    // Dedicated port (not 3000) so it never clashes with a developer's `pnpm dev`, which
    // serves HTTPS on 3000 — reusing that over an HTTP probe would hang every test.
    baseURL: 'http://localhost:3100',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    // Pre-compile the heavy /launch routes once (see e2e/setup/warmup.setup.js) so no spec eats a
    // cold `next dev` on-demand compile — the root cause of ERR_ABORTED / waitForURL flakes.
    { name: 'warmup', testMatch: /setup\/warmup\.setup\.js$/ },
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, dependencies: ['warmup'] },
  ],
  webServer: {
    command: 'pnpm exec next dev --port 3100',
    url: 'http://localhost:3100',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    // Point the app's hardhat RPC at the e2e anvil (a dedicated port, default 8546 — see
    // chain.js E2E_ANVIL_PORT). Without this the app reads the hardhat default :8545, i.e. a
    // developer's local dev chain, and the e2e run silently talks to the wrong chain.
    env: {
      NEXT_PUBLIC_ENABLE_HARDHAT: 'true',
      NEXT_PUBLIC_HARDHAT_RPC_URL: `http://127.0.0.1:${process.env.E2E_ANVIL_PORT || 8546}`,
    },
  },
})
