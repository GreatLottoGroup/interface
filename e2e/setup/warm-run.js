// Fast iterative e2e: pre-warm the Next dev server, then run Playwright reusing it.
//
//   pnpm e2e:fast [playwright args]     e.g.  pnpm e2e:fast 18-scratch-display-values
//
// Why: `next dev` compiles routes ON FIRST HIT. The first `/launch/*` navigation compiles the
// whole launch shell (wagmi/rainbowkit/walletconnect) — cold, that alone can approach the
// per-test timeout, so a single-spec run flakes on compile rather than on the assertion. This
// starts the dev server, curls the heavy routes so they're already compiled, then hands off to
// `playwright test` — which reuses the running server (playwright.config.js `reuseExistingServer`).
// Warm single-spec runs drop from ~120s+ (cold, near timeout) to ~25-40s.
//
// PATH note: like plain `pnpm e2e`, Playwright's globalSetup spawns `anvil`, so `~/.foundry/bin`
// must be on PATH when you invoke this. Cleanup of a leftover server: `pnpm e2e:kill`.
import { spawn } from 'node:child_process'
import { killByPort, ANVIL_PORT } from './chain.js'

const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3100)
const BASE = `http://localhost:${WEB_PORT}`

// The launch SHELL (the expensive compile) is shared by every /launch route, so hitting any one
// warms it for all specs; the rest pre-compile the per-page chunks the common flows navigate to.
const WARM_ROUTES = [
  // scratchcard side
  '/launch/scratchcard/mint-card',
  '/launch/scratchcard/manage-cards',
  '/launch/scratchcard/manage-cards/detail/?tokenId=1',
  '/launch/scratchcard/buy-card',
  '/launch/scratchcard/card/?tokenId=1',
  // lottery side
  '/launch/lottery/buy-ticket',
  '/launch/lottery/my-tickets',
  '/launch/lottery/open-position',
]

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function ping(path = '/', timeoutMs = 4000) {
  const ac = new AbortController()
  const t = setTimeout(() => ac.abort(), timeoutMs)
  try {
    const res = await fetch(`${BASE}${path}`, { signal: ac.signal, redirect: 'manual' })
    return res.status // 200 root, 308 for trailing-slash routes — both mean "compiled/served"
  } catch {
    return 0
  } finally {
    clearTimeout(t)
  }
}

async function main() {
  const args = process.argv.slice(2)

  // Respect an already-running dev server (a developer's own): reuse it, never kill it.
  const already = (await ping('/')) !== 0
  let devProc = null

  if (already) {
    console.log(`[e2e:fast] reusing dev server already on :${WEB_PORT}`)
  } else {
    console.log(`[e2e:fast] starting dev server on :${WEB_PORT} …`)
    devProc = spawn('pnpm', ['exec', 'next', 'dev', '--port', String(WEB_PORT)], {
      stdio: 'ignore',
      env: {
        ...process.env,
        NEXT_PUBLIC_ENABLE_HARDHAT: 'true',
        NEXT_PUBLIC_HARDHAT_RPC_URL: `http://127.0.0.1:${ANVIL_PORT}`,
      },
    })
    // Wait for boot (root responds).
    let up = false
    for (let i = 0; i < 60; i++) {
      if ((await ping('/')) !== 0) { up = true; break }
      await sleep(2000)
    }
    if (!up) {
      devProc.kill('SIGKILL')
      console.error('[e2e:fast] dev server failed to boot in time')
      process.exit(1)
    }
  }

  // Warm the heavy routes (compile happens even though on-chain reads fail without anvil).
  console.log('[e2e:fast] warming routes …')
  for (const r of WARM_ROUTES) {
    const code = await ping(r, 180_000)
    console.log(`  ${r} -> ${code || 'ERR'}`)
  }

  // Hand off to Playwright — reuses the warm server (config `reuseExistingServer`).
  console.log(`[e2e:fast] running: playwright test ${args.join(' ')}`)
  const pw = spawn('pnpm', ['exec', 'playwright', 'test', ...args], { stdio: 'inherit', env: process.env })

  const cleanup = () => {
    // Only tear down a server WE started; leave a developer's own server alone.
    if (devProc) killByPort(WEB_PORT)
  }
  process.on('SIGINT', () => { pw.kill('SIGINT') })

  pw.on('close', (code) => {
    cleanup()
    process.exit(code ?? 1)
  })
}

main()
