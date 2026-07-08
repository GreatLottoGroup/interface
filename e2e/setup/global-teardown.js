// Stop the anvil started by global-setup.
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { killByPort } from './chain.js'
import { COVERAGE_ENABLED, generateCoverageReport } from './coverage.js'

const PID_FILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'state', '.anvil.pid')

export default async function globalTeardown() {
  // Merge the per-test V8 cache into the final report (e2e/coverage/) before we tear anvil down.
  if (COVERAGE_ENABLED) {
    try {
      await generateCoverageReport()
    } catch (err) {
      console.error('[e2e] coverage report generation failed:', err)
    }
  }

  if (existsSync(PID_FILE)) {
    const pid = Number(readFileSync(PID_FILE, 'utf8').trim())
    if (pid) {
      try {
        process.kill(pid, 'SIGTERM')
      } catch {
        /* already gone */
      }
    }
    rmSync(PID_FILE, { force: true })
  }
  killByPort()
}
