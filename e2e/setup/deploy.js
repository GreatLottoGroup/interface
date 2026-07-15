// Orchestrates a deterministic local deployment of the three contract repos onto a
// running anvil, funds BOTH test accounts with GLC (+ USDC on the fork), then dumps the
// chain state + resolved addresses so later runs can `--load-state` instantly.
// NOTE: the prize pools are deliberately NOT pre-approved — each payment flow does its own
// approve/permit so the E2E actually exercises those branches (see step 4 / TEST-PLAN #1).
//
// Run directly to (re)generate the snapshot:  node e2e/setup/deploy.js
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseEther, parseUnits } from 'viem'
import {
  ANVIL_RPC,
  ARB_USDC,
  FORK_BLOCK,
  NO_FORK,
  TEST_ACCOUNT,
  TEST_ACCOUNT_2,
  dealUsdc,
  dumpState,
  killByPort,
  makeClients,
  readJsonIfExists,
  startAnvil,
} from './chain.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const INTERFACE_ROOT = resolve(HERE, '../..')
const WORKSPACE = resolve(INTERFACE_ROOT, '..')
const REPO = {
  infra: join(WORKSPACE, 'infrastructure'),
  core: join(WORKSPACE, 'GreatLottoCore'),
  scratch: join(WORKSPACE, 'ScratchCard'),
}

export const STATE_DIR = join(HERE, '..', 'state')
export const ADDRESSES_PATH = join(STATE_DIR, 'addresses.json')
export const STATE_PATH = join(STATE_DIR, 'anvil-state.json')
export const MANIFEST_PATH = join(STATE_DIR, 'manifest.json')

const OWNER = TEST_ACCOUNT
const ENTROPY_PROVIDER = '0x0000000000000000000000000000000000000001'

const erc20Abi = [
  { type: 'function', name: 'mintFor', stateMutability: 'nonpayable', inputs: [{ name: 'recipient', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [{ type: 'bool' }] },
  { type: 'function', name: 'approve', stateMutability: 'nonpayable', inputs: [{ name: 'spender', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [{ type: 'bool' }] },
  { type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'a', type: 'address' }], outputs: [{ type: 'uint256' }] },
]

function hardhatDeploy(repoDir, modulePath, parametersPath, rpc = ANVIL_RPC) {
  const r = spawnSync(
    'npx',
    ['hardhat', 'ignition', 'deploy', modulePath, '--network', 'localhost', '--parameters', parametersPath, '--reset'],
    // Point each repo's `localhost` network at the e2e anvil (rpc). Their hardhat.config reads
    // HARDHAT_LOCALHOST_URL (default :8545), so without this the deploy targets :8545 (a dev
    // chain) while the suite's anvil/reads are on the e2e port (:8546) → every read returns 0x.
    { cwd: repoDir, encoding: 'utf8', input: 'y\n', env: { ...process.env, HARDHAT_LOCALHOST_URL: rpc } },
  )
  if (r.status !== 0) {
    throw new Error(`ignition deploy failed in ${repoDir} (${modulePath}):\n${r.stdout}\n${r.stderr}`)
  }
  return r.stdout
}

async function readDeployed(repoDir) {
  const path = join(repoDir, 'ignition', 'deployments', 'chain-31337', 'deployed_addresses.json')
  const raw = await readJsonIfExists(path)
  if (!raw) throw new Error(`missing deployed_addresses.json in ${repoDir}`)
  // Keys look like "Module#Contract"; index by the contract name (last segment).
  const byName = {}
  for (const [k, v] of Object.entries(raw)) byName[k.split('#').pop()] = v
  return byName
}

const TEMP_PARAM_REL = 'ignition/parameters/localhost.e2e.json'

async function writeParams(repoDir, moduleKey, params) {
  const path = join(repoDir, TEMP_PARAM_REL)
  await writeFile(path, JSON.stringify({ [moduleKey]: params }, null, 2))
  return TEMP_PARAM_REL
}

// Remove the generated per-repo param files so a deploy (success OR failure) never leaves
// uncommitted dirt in the sibling contract repos.
function cleanTempParams() {
  for (const dir of [REPO.core, REPO.scratch]) {
    const p = join(dir, TEMP_PARAM_REL)
    if (existsSync(p)) rmSync(p)
  }
}

/**
 * Full deterministic deploy against an already-running anvil at `rpc`.
 * Returns the resolved address book (the 31337 block the app will consume).
 */
export async function runFullDeploy({ rpc = ANVIL_RPC } = {}) {
  const { publicClient, walletClient, account } = makeClients(rpc)
  try {
  // 1) infrastructure (GLC / DaoCoin / DaoBenefitPool / SalesChannel)
  hardhatDeploy(REPO.infra, 'ignition/modules/infrastructure.js', 'ignition/parameters/localhost.json', rpc)
  const infra = await readDeployed(REPO.infra)
  const glc = infra.GreatLottoCoinTest
  // sales-vault-replace-dao: DaoCoin / DaoBenefitPool removed from infrastructure;
  // sales profit now flows into the ERC4626 SalesVault. Both Core and ScratchCard
  // PrizePool constructors take salesVaultAddress + salesChannelAddress.
  const salesVault = infra.SalesVault
  const salesChannel = infra.SalesChannel

  // 2) GreatLottoCore — feed it the REAL infra addresses (not the hardcoded localhost.json).
  const coreParams = {
    owner: OWNER,
    greatLottoCoinAddress: glc,
    salesVaultAddress: salesVault,
    salesChannelAddress: salesChannel,
    entropyProvider: ENTROPY_PROVIDER,
  }
  const coreParamsRel = await writeParams(REPO.core, 'GreatLottoCoreLocal', coreParams)
  hardhatDeploy(REPO.core, 'ignition/modules/GreatLottoCoreLocal.js', coreParamsRel, rpc)
  const core = await readDeployed(REPO.core)

  // 3) ScratchCard — same infra addresses.
  const scratchParams = {
    owner: OWNER,
    greatLottoCoinAddress: glc,
    salesVaultAddress: salesVault,
    salesChannelAddress: salesChannel,
    entropyProvider: ENTROPY_PROVIDER,
  }
  const scratchParamsRel = await writeParams(REPO.scratch, 'ScratchCardLocalModule', scratchParams)
  hardhatDeploy(REPO.scratch, 'ignition/modules/ScratchCardLocal.js', scratchParamsRel, rpc)
  const scratch = await readDeployed(REPO.scratch)

  // 4) Fund BOTH accounts (#0 owner/creator/investor, #1 independent buyer) with GLC + USDC.
  //    NO pre-approval of the prize pools — each payment flow does its own approve/permit so the
  //    E2E actually exercises those paths (TEST-PLAN #1). GLC via mintFor (owner has admin role);
  //    USDC via balance-slot overwrite on the fork (no whale — TEST-PLAN #2).
  for (const to of [TEST_ACCOUNT, TEST_ACCOUNT_2]) {
    const mint = await walletClient.writeContract({
      address: glc, abi: erc20Abi, functionName: 'mintFor', args: [to, parseEther('10000000')],
    })
    await publicClient.waitForTransactionReceipt({ hash: mint })
  }
  if (!NO_FORK) {
    for (const to of [TEST_ACCOUNT, TEST_ACCOUNT_2]) {
      const slot = await dealUsdc(to, parseUnits('10000000', 6), rpc)
      console.log(`[e2e] dealt 10,000,000 USDC to ${to} (balance slot ${slot})`)
    }
  }

  // 5) Resolved address book — mirrors interface/src/app/launch/address.json's 31337 shape,
  //    plus mockEntropy addresses the tests need to drive the Pyth callback.
  const addresses = {
    chainId: 31337,
    // GLC = our deployed test coin (18 dec). USDC = the real forked Arbitrum USDC (6 dec),
    // already the GLC whitelist token → payable via GLC.mint(USDC,…). Omitted when NO_FORK.
    payToken: NO_FORK ? { GLC: glc } : { GLC: glc, USDC: ARB_USDC },
    contracts: {
      GreatLottoContractAddress: core.GreatLotto,
      PrizePoolContractAddress: core.PrizePool,
      GreatCoinContractAddress: glc,
      GreatNftContractAddress: core.GreatLottoNFT,
      // The open-position UI + useInvestmentPosition read InvestmentPositionContractAddress;
      // core ignition exposes the ERC721 position NFT under the contract name "InvestmentPosition".
      InvestmentPositionContractAddress: core.InvestmentPosition,
      SalesVaultContractAddress: salesVault,
      SalesChannelContractAddress: salesChannel,
      ScratchCardContractAddress: scratch.ScratchCard,
      ScratchCardNFTContractAddress: scratch.ScratchCardNFT,
      ScratchCardPrizePoolContractAddress: scratch.PrizePool,
    },
    entropy: { entropyAddress: scratch.MockEntropy, entropyProvider: ENTROPY_PROVIDER },
    mockEntropy: { core: core.MockEntropy, scratchcard: scratch.MockEntropy },
    testAccount: account.address,
  }
  return addresses
  } finally {
    cleanTempParams()
  }
}

// ---- fingerprint: redeploy whenever a deployed contract's bytecode or wiring changes ----
async function fileBytes(path) {
  if (!existsSync(path)) return Buffer.from('')
  return readFile(path)
}
export async function computeFingerprint() {
  const inputs = [
    join(REPO.infra, 'artifacts/contracts/test/GreatLottoCoinTest.sol/GreatLottoCoinTest.json'),
    join(REPO.core, 'artifacts/contracts/GreatLotto.sol/GreatLotto.json'),
    join(REPO.core, 'artifacts/contracts/PrizePool.sol/PrizePool.json'),
    join(REPO.core, 'artifacts/contracts/mocks/MockEntropy.sol/MockEntropy.json'),
    join(REPO.scratch, 'artifacts/contracts/ScratchCard.sol/ScratchCard.json'),
    join(REPO.scratch, 'artifacts/contracts/PrizePool.sol/PrizePool.json'),
    join(REPO.scratch, 'artifacts/contracts/mocks/MockEntropy.sol/MockEntropy.json'),
    join(REPO.infra, 'ignition/modules/infrastructure.js'),
    join(REPO.core, 'ignition/modules/GreatLottoCoreLocal.js'),
    join(REPO.scratch, 'ignition/modules/ScratchCardLocal.js'),
    // Deploy params affect wiring/addresses too — invalidate the snapshot when they change.
    join(REPO.infra, 'ignition/parameters/localhost.json'),
    join(REPO.core, 'ignition/parameters/localhost.json'),
    join(REPO.scratch, 'ignition/parameters/localhost.json'),
    fileURLToPath(import.meta.url), // bump when the deploy script itself changes
  ]
  const h = createHash('sha256')
  for (const p of inputs) {
    h.update(p)
    h.update(await fileBytes(p))
  }
  // Fork params affect the base chain state (real USDC presence) → invalidate the snapshot
  // when they change, so a GLC-only (NO_FORK) snapshot is never reused for a forked run.
  h.update(`fork:${NO_FORK ? 'none' : FORK_BLOCK}`)
  return h.digest('hex')
}

export async function snapshotIsFresh() {
  const manifest = await readJsonIfExists(MANIFEST_PATH)
  if (!manifest || !existsSync(STATE_PATH) || !existsSync(ADDRESSES_PATH)) return false
  return manifest.fingerprint === (await computeFingerprint())
}

async function main() {
  mkdirSync(STATE_DIR, { recursive: true })
  killByPort()
  const anvil = await startAnvil()
  try {
    console.log('[e2e] deploying contracts onto anvil…')
    const addresses = await runFullDeploy({ rpc: anvil.rpc })
    await writeFile(ADDRESSES_PATH, JSON.stringify(addresses, null, 2))
    await dumpState(STATE_PATH, anvil.rpc)
    await writeFile(MANIFEST_PATH, JSON.stringify({ fingerprint: await computeFingerprint() }, null, 2))
    console.log('[e2e] snapshot written to', STATE_DIR)
    console.log('[e2e] ScratchCard:', addresses.contracts.ScratchCardContractAddress)
    console.log('[e2e] GreatLotto :', addresses.contracts.GreatLottoContractAddress)
  } finally {
    cleanTempParams() // runFullDeploy already does this; harmless belt-and-suspenders
    await anvil.stop()
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
