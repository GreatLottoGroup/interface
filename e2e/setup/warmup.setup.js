// Playwright "setup" project: pre-compile the heavy /launch routes ONCE so the real specs never
// eat a cold `next dev` on-demand compile. Wired via playwright.config.js as a dependency of the
// chromium project — so it runs after the webServer is confirmed up and before any spec.
//
// Why a setup PROJECT and not globalSetup: globalSetup can run before the webServer is listening,
// so a warm fetch there could deadlock or fail. A setup project is an ordinary test, so the
// webServer is guaranteed ready when it runs.
//
// Warming is Node-side `fetch` (same proven approach as warm-run.js / e2e:fast) — the dev server
// compiles the route to serve the request, which is all warming needs; no browser page required.
//
// CRITICAL: this must NEVER fail the suite. chromium `dependsOn` warmup, so a failed/timed-out
// warmup skips every spec. So: the test timeout is disabled (setTimeout(0)) and warming is bounded
// by a self-imposed budget + per-route abort; any route that can't warm is just left to compile
// lazily on its first spec hit. Warming is best-effort speed, not correctness.
import { test as setup } from '@playwright/test'
import { WARM_ROUTES } from './warm-routes.js'

setup('warm /launch routes', async ({ baseURL }) => {
  // e2e:fast (warm-run.js) already fetch-warmed the routes before spawning Playwright — skip.
  if (process.env.E2E_PREWARMED === '1') return

  setup.setTimeout(0) // no Playwright test timeout — self-bounded below so it can never fail the run
  const deadline = Date.now() + 8 * 60_000 // overall soft budget for the whole warm pass

  for (const route of WARM_ROUTES) {
    if (Date.now() > deadline) {
      console.warn('[warmup] budget exhausted — remaining routes will compile on first spec hit')
      break
    }
    const ac = new AbortController()
    const t = setTimeout(() => ac.abort(), 120_000) // per-route cap (cold compile of the shell)
    try {
      // redirect:'manual' — trailingSlash:true routes answer 308; that still means "compiled".
      await fetch(`${baseURL}${route}`, { signal: ac.signal, redirect: 'manual' })
    } catch (err) {
      console.warn(`[warmup] ${route} did not warm: ${err?.message || err}`)
    } finally {
      clearTimeout(t)
    }
  }
})
