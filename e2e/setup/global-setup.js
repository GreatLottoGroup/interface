// Playwright global setup: bring up an anvil at :8545 with the contracts deployed.
// Fast path loads the committed snapshot; on a fingerprint miss it redeploys and refreshes it.
import { mkdirSync, writeFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dumpState, killByPort, startAnvil } from './chain.js'
import { COVERAGE_ENABLED, cleanCoverageCache } from './coverage.js'
import {
  ADDRESSES_PATH,
  MANIFEST_PATH,
  STATE_DIR,
  STATE_PATH,
  computeFingerprint,
  runFullDeploy,
  snapshotIsFresh,
} from './deploy.js'

const PID_FILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'state', '.anvil.pid')

export default async function globalSetup() {
  mkdirSync(STATE_DIR, { recursive: true })
  killByPort()

  // Wipe last run's per-test V8 data so the merged report reflects only this run.
  if (COVERAGE_ENABLED) cleanCoverageCache()

  const fresh = await snapshotIsFresh()
  if (fresh) {
    console.log('[e2e] snapshot fresh — loading anvil state')
    const anvil = await startAnvil({ loadStatePath: STATE_PATH })
    writeFileSync(PID_FILE, String(anvil.pid))
    return
  }

  console.log('[e2e] snapshot stale or missing — redeploying contracts')
  const anvil = await startAnvil()
  writeFileSync(PID_FILE, String(anvil.pid))
  const addresses = await runFullDeploy({ rpc: anvil.rpc })
  await writeFile(ADDRESSES_PATH, JSON.stringify(addresses, null, 2))
  await dumpState(STATE_PATH, anvil.rpc)
  await writeFile(MANIFEST_PATH, JSON.stringify({ fingerprint: await computeFingerprint() }, null, 2))
  console.log('[e2e] snapshot refreshed')
}
