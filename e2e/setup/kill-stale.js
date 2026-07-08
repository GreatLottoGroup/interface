// Safely clean up stale e2e processes left behind by an interrupted / force-killed run
// (a lingering anvil, the reused Next dev webServer, or an orphaned Playwright CLI).
//
//   node e2e/setup/kill-stale.js      (or: pnpm e2e:kill)
//
// ⚠️ Do NOT clean up with `pkill -f "playwright"` / `pkill -f "playwright.*test"`. The Next dev
// webServer's own argv contains the pnpm store path `.../next@…_@playwright+test@1.60.0_…`, so a
// broad `-f playwright` match KILLS THE DEV SERVER TOO (and anything else that merely depends on
// Playwright). Kill by PORT, or by a path precise enough to hit only the Playwright test CLI.
import { spawnSync } from 'node:child_process'
import { killByPort, ANVIL_PORT } from './chain.js'

// Playwright's own webServer (playwright.config.js → `next dev --port 3100`).
const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3100)

// 1) Kill by port — unambiguous: frees the anvil RPC and the dev-server port regardless of argv.
killByPort(ANVIL_PORT) // e2e anvil (default 8546)
killByPort(WEB_PORT)   // Next dev webServer (default 3100)

// 2) Kill any orphaned Playwright CLI by a PRECISE path. `@playwright/test/cli.js` (real slashes,
//    ends in `cli.js`) matches only the test runner — it can NOT match the dev server's pnpm path
//    `@playwright+test@<ver>` (a `+`-joined store segment with no `/cli.js`). This is the whole
//    point of the pattern: specific enough that `next dev` is never collateral.
spawnSync('bash', ['-c', `pkill -f "@playwright/test/cli.js" 2>/dev/null || true`], { stdio: 'ignore' })

console.log(`[e2e] killed stale processes on ports ${ANVIL_PORT} (anvil) + ${WEB_PORT} (webServer), and any orphaned @playwright/test CLI`)
