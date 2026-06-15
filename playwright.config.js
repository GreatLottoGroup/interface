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
  timeout: 120_000,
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
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'pnpm exec next dev --port 3100',
    url: 'http://localhost:3100',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: { NEXT_PUBLIC_ENABLE_HARDHAT: 'true' },
  },
})
