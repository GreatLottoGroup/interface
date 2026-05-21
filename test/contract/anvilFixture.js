import { spawn, spawnSync } from 'node:child_process'
import { createPublicClient, createTestClient, createWalletClient, http } from 'viem'
import { hardhat } from 'viem/chains'
import { privateKeyToAccount } from 'viem/accounts'

export const ANVIL_PORT = Number(process.env.ANVIL_PORT ?? 8546)
export const ANVIL_RPC = `http://127.0.0.1:${ANVIL_PORT}`

// Anvil's first deterministic account (Hardhat / Foundry default).
export const TEST_PRIVATE_KEY =
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80'
export const TEST_ACCOUNT_ADDRESS = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266'

export function isAnvilAvailable() {
  if (process.env.SKIP_ANVIL === '1') return false
  const r = spawnSync('anvil', ['--version'], { stdio: 'ignore' })
  return r.status === 0
}

/**
 * Spawn an Anvil instance and wait until it accepts JSON-RPC.
 * Throws if anvil isn't on PATH — gate calls with `isAnvilAvailable()`.
 */
export async function startAnvil(args = []) {
  const proc = spawn('anvil', ['--port', String(ANVIL_PORT), '--silent', ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  proc.on('error', (err) => {
    console.error('[anvil] spawn error:', err)
  })

  const account = privateKeyToAccount(TEST_PRIVATE_KEY)
  const transport = http(ANVIL_RPC)
  const publicClient = createPublicClient({ chain: hardhat, transport })
  const testClient = createTestClient({ chain: hardhat, mode: 'anvil', transport })
  const walletClient = createWalletClient({ chain: hardhat, transport, account })

  // Poll until JSON-RPC responds (max 10s).
  const start = Date.now()
  while (Date.now() - start < 10_000) {
    try {
      await publicClient.getChainId()
      break
    } catch {
      await new Promise((r) => setTimeout(r, 200))
    }
  }

  return {
    rpc: ANVIL_RPC,
    proc,
    publicClient,
    testClient,
    walletClient,
    stop: () =>
      new Promise((resolve) => {
        if (proc.killed) return resolve()
        proc.once('exit', () => resolve())
        proc.kill('SIGTERM')
      }),
  }
}
