// Anvil lifecycle for E2E: start (optionally from a dumped state), stop, dump/load state.
// The interface package is CommonJS; this folder is ESM via e2e/package.json.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { createPublicClient, createWalletClient, http } from 'viem'
import { hardhat } from 'viem/chains'
import { privateKeyToAccount } from 'viem/accounts'

// Foundry installs to ~/.foundry/bin which is not always on the spawned shell PATH.
const FOUNDRY_BIN = `${process.env.HOME}/.foundry/bin`
const ANVIL_BIN = existsSync(`${FOUNDRY_BIN}/anvil`) ? `${FOUNDRY_BIN}/anvil` : 'anvil'

export const ANVIL_PORT = Number(process.env.E2E_ANVIL_PORT ?? 8545)
export const ANVIL_RPC = `http://127.0.0.1:${ANVIL_PORT}`

// Anvil / Hardhat default account #0 — unlocked, so the node signs eth_sendTransaction for it.
export const TEST_PRIVATE_KEY =
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80'
export const TEST_ACCOUNT = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266'

export function isAnvilAvailable() {
  const r = spawnSync(ANVIL_BIN, ['--version'], { stdio: 'ignore' })
  return r.status === 0
}

export function makeClients(rpc = ANVIL_RPC) {
  const account = privateKeyToAccount(TEST_PRIVATE_KEY)
  const transport = http(rpc)
  return {
    account,
    publicClient: createPublicClient({ chain: hardhat, transport }),
    walletClient: createWalletClient({ chain: hardhat, transport, account }),
  }
}

/**
 * Spawn anvil and wait until JSON-RPC answers. Pass `loadStatePath` to restore a
 * previously dumped state file (produced by dumpState below).
 */
export async function startAnvil({ loadStatePath } = {}) {
  const proc = spawn(ANVIL_BIN, ['--port', String(ANVIL_PORT), '--chain-id', '31337', '--silent'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  proc.on('error', (err) => console.error('[anvil] spawn error:', err))

  const { publicClient } = makeClients()
  const start = Date.now()
  let ready = false
  while (Date.now() - start < 15_000) {
    try {
      await publicClient.getChainId()
      ready = true
      break
    } catch {
      await new Promise((r) => setTimeout(r, 200))
    }
  }
  if (!ready) {
    proc.kill('SIGKILL')
    throw new Error('anvil did not become ready within 15s')
  }

  // Restore a prior snapshot. The blob is what anvil_dumpState returns (gzip hex),
  // which only anvil_loadState accepts — the --load-state CLI flag wants a different JSON format.
  if (loadStatePath && existsSync(loadStatePath)) {
    await loadState(loadStatePath)
  }
  return {
    proc,
    pid: proc.pid,
    rpc: ANVIL_RPC,
    stop: () =>
      new Promise((resolve) => {
        if (proc.killed) return resolve()
        proc.once('exit', () => resolve())
        proc.kill('SIGTERM')
      }),
  }
}

// Restore state previously written by dumpState (gzip hex blob) via the anvil_loadState RPC.
export async function loadState(path, rpc = ANVIL_RPC) {
  const hex = (await readFile(path, 'utf8')).trim()
  const res = await fetch(rpc, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'anvil_loadState', params: [hex] }),
  })
  const json = await res.json()
  if (json.error) throw new Error(`anvil_loadState failed: ${json.error.message}`)
}

// anvil_dumpState returns a hex blob of the full chain state; persist it to disk.
export async function dumpState(path, rpc = ANVIL_RPC) {
  const res = await fetch(rpc, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'anvil_dumpState', params: [] }),
  })
  const json = await res.json()
  if (json.error) throw new Error(`anvil_dumpState failed: ${json.error.message}`)
  await writeFile(path, json.result, 'utf8')
}

// Kill any anvil bound to ANVIL_PORT (used by teardown / before a fresh start).
export function killByPort(port = ANVIL_PORT) {
  spawnSync('bash', ['-c', `lsof -ti tcp:${port} | xargs kill -9 2>/dev/null || true`], {
    stdio: 'ignore',
  })
}

export async function readJsonIfExists(path) {
  if (!existsSync(path)) return null
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch {
    return null
  }
}
