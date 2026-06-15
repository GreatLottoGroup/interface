// Stop the anvil started by global-setup.
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { killByPort } from './chain.js'

const PID_FILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'state', '.anvil.pid')

export default async function globalTeardown() {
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
