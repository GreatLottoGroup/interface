// Anvil lifecycle for E2E: start (optionally from a dumped state), stop, dump/load state.
// The interface package is CommonJS; this folder is ESM via e2e/package.json.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPublicClient, createWalletClient, http, keccak256, encodeAbiParameters, pad, toHex, erc20Abi } from 'viem'
import { hardhat } from 'viem/chains'
import { privateKeyToAccount } from 'viem/accounts'

// Foundry installs to ~/.foundry/bin which is not always on the spawned shell PATH.
const FOUNDRY_BIN = `${process.env.HOME}/.foundry/bin`
const ANVIL_BIN = existsSync(`${FOUNDRY_BIN}/anvil`) ? `${FOUNDRY_BIN}/anvil` : 'anvil'

export const ANVIL_PORT = Number(process.env.E2E_ANVIL_PORT ?? 8546)
export const ANVIL_RPC = `http://127.0.0.1:${ANVIL_PORT}`

// Anvil / Hardhat default account #0 — unlocked, so the node signs eth_sendTransaction for it.
// #0 is owner/creator/investor/channel-owner; #1 is the independent BUYER (isolates balance
// assertions so buyer spend never mixes with owner's profit rebates — see TEST-PLAN C.4/R1).
export const TEST_PRIVATE_KEY =
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80'
export const TEST_ACCOUNT = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266'
export const TEST_PRIVATE_KEY_2 =
  '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d'
export const TEST_ACCOUNT_2 = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8'

// ---- Arbitrum fork (for the REAL USDC at the whitelisted address) --------------------------
// We fork Arbitrum One so the whitelisted USDC (0xaf88…5831) is the genuine FiatTokenV2_2
// (real proxy / 6 decimals / EIP-2612 permit), then mint balances via anvil_setStorageAt.
// chain-id stays 31337 (the app's address book + injected wallet expect 31337); forking only
// pulls in USDC's code+layout.
export const ARB_USDC = '0xaf88d065e77c8cC2239327C5EDb3A432268e5831'
// FiatTokenV2_2 packs balance+blacklist in the `balanceAndBlacklistStates` mapping at slot 9.
const USDC_BALANCE_SLOT = 9
export const FORK_BLOCK = Number(process.env.E2E_FORK_BLOCK ?? 480348820)
export const NO_FORK = process.env.E2E_NO_FORK === '1'

// Resolve an Arbitrum archive RPC: explicit override → Alchemy key (interface .env or workspace
// ScratchCard/.env) → public endpoint (may lack archive state at the pinned block).
export function resolveArbRpc() {
  if (process.env.E2E_ARB_RPC) return process.env.E2E_ARB_RPC
  const key = process.env.ALCHEMY_API_KEY || readEnvKey('ALCHEMY_API_KEY') || readEnvKey('NEXT_PUBLIC_ALCHEMY_API_KEY')
  if (key) return `https://arb-mainnet.g.alchemy.com/v2/${key}`
  return 'https://arb1.arbitrum.io/rpc'
}

// Best-effort read of a KEY=value from the workspace .env files (no dotenv dependency).
function readEnvKey(name) {
  const here = dirname(fileURLToPath(import.meta.url))
  const candidates = [
    join(here, '..', '..', '.env'),               // interface/.env
    join(here, '..', '..', '..', 'ScratchCard', '.env'),
  ]
  for (const p of candidates) {
    try {
      const line = readFileSync(p, 'utf8').split('\n').find((l) => l.trim().startsWith(`${name}=`))
      if (line) {
        const v = line.slice(line.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')
        if (v) return v
      }
    } catch { /* missing file */ }
  }
  return ''
}

export function isAnvilAvailable() {
  const r = spawnSync(ANVIL_BIN, ['--version'], { stdio: 'ignore' })
  return r.status === 0
}

export function makeClients(rpc = ANVIL_RPC, privateKey = TEST_PRIVATE_KEY) {
  const account = privateKeyToAccount(privateKey)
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
  const args = ['--port', String(ANVIL_PORT), '--chain-id', '31337', '--silent']
  // Fork Arbitrum so the whitelisted USDC is the real contract (unless E2E_NO_FORK=1 for a
  // GLC-only fast local run). chain-id is forced to 31337 above regardless of the fork's 42161.
  if (!NO_FORK) {
    const forkUrl = resolveArbRpc()
    args.push('--fork-url', forkUrl)
    if (FORK_BLOCK) args.push('--fork-block-number', String(FORK_BLOCK))
    console.log(`[anvil] forking Arbitrum @${FORK_BLOCK || 'latest'} via ${forkUrl.replace(/\/v2\/.*$/, '/v2/***')}`)
  }

  const { publicClient } = makeClients()
  // Forking fetches remote archive state before the first RPC answers, and the upstream RPC is
  // intermittently slow/rate-limited on cold start → retry the spawn a few times (kill + respawn
  // gives a fresh connection) rather than failing a whole run on one slow fetch.
  const perAttempt = NO_FORK ? 15_000 : 75_000
  const attempts = NO_FORK ? 1 : 3
  let proc
  for (let attempt = 1; attempt <= attempts; attempt++) {
    proc = spawn(ANVIL_BIN, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    proc.on('error', (err) => console.error('[anvil] spawn error:', err))
    const start = Date.now()
    let ready = false
    while (Date.now() - start < perAttempt) {
      try { await publicClient.getChainId(); ready = true; break } catch { await new Promise((r) => setTimeout(r, 200)) }
    }
    if (ready) break
    console.warn(`[anvil] not ready in ${perAttempt / 1000}s (attempt ${attempt}/${attempts}) — respawning`)
    proc.kill('SIGKILL')
    killByPort()
    await new Promise((r) => setTimeout(r, 1000))
    if (attempt === attempts) throw new Error(`anvil did not become ready after ${attempts} attempts`)
  }

  // Restore a prior snapshot. The blob is what anvil_dumpState returns (gzip hex),
  // which only anvil_loadState accepts — the --load-state CLI flag wants a different JSON format.
  if (loadStatePath && existsSync(loadStatePath)) {
    await loadState(loadStatePath)
  }

  // Fork gotcha: on Arbitrum the anvil dev accounts (#0/#1) carry EIP-7702 delegation CODE, so
  // OZ ERC721 _safeMint (position + lottery ticket NFTs) sees them as contracts and reverts with
  // ERC721InvalidReceiver. We only use these accounts as test signers, not their mainnet code —
  // clear it so they behave as plain EOAs. Idempotent; runs after loadState (which may re-add it).
  if (!NO_FORK) {
    for (const a of [TEST_ACCOUNT, TEST_ACCOUNT_2]) {
      await rpc('anvil_setCode', [a, '0x'])
    }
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

// ---- USDC provisioning on the fork (setStorageAt, no whale) --------------------------------

async function rpc(method, params = [], url = ANVIL_RPC) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  const json = await res.json()
  if (json.error) throw new Error(`${method} failed: ${JSON.stringify(json.error)}`)
  return json.result
}

// keccak256(abi.encode(holder, mappingSlot)) — the storage key for `mapping(address=>uint) @ slot`.
function mappingSlotKey(holder, mappingSlot) {
  return keccak256(encodeAbiParameters(
    [{ type: 'address' }, { type: 'uint256' }],
    [holder, BigInt(mappingSlot)],
  ))
}

/**
 * Give `holder` `amount` (raw 6-dec units) of the forked real USDC by overwriting its balance
 * slot. Tries the known FiatTokenV2_2 slot (9) first, then safely probes 0..20, restoring any
 * miss so we never corrupt an unrelated slot. Verifies via balanceOf. Returns the slot used.
 */
export async function dealUsdc(holder, amount, url = ANVIL_RPC) {
  const { publicClient } = makeClients(url)
  const value = pad(toHex(BigInt(amount)), { size: 32 })
  const balanceOf = () => publicClient.readContract({ address: ARB_USDC, abi: erc20Abi, functionName: 'balanceOf', args: [holder] })

  const candidates = [USDC_BALANCE_SLOT, ...Array.from({ length: 21 }, (_, i) => i).filter((i) => i !== USDC_BALANCE_SLOT)]
  for (const s of candidates) {
    const key = mappingSlotKey(holder, s)
    const orig = await rpc('eth_getStorageAt', [ARB_USDC, key, 'latest'], url)
    await rpc('anvil_setStorageAt', [ARB_USDC, key, value], url)
    if ((await balanceOf()) === BigInt(amount)) return s
    await rpc('anvil_setStorageAt', [ARB_USDC, key, orig], url) // restore on miss
  }
  throw new Error(`dealUsdc: could not locate USDC balance slot for ${holder}`)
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
