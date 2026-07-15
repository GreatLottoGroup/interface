// On-chain read/write backbone for the E2E assertions. Money quantities and state-machine
// facts are read directly via viem (exact, race-free, decimal-safe) rather than scraped from
// formatted UI text. Writes (mintGLC) use the unlocked anvil test account.
//
// All ABIs load from the same src/app/abi/*.json the app uses (so they can't drift from the UI).
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { makeClients, ANVIL_RPC } from '../setup/chain.js'
import { addresses } from '../fixtures/wallet.js'

const ABI_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'app', 'abi')
const loadAbi = (name) => {
  const j = JSON.parse(readFileSync(join(ABI_DIR, name), 'utf8'))
  return j.abi || j
}

const SALES_CHANNEL_ABI = loadAbi('SalesChannel.json')
const SALES_VAULT_ABI = loadAbi('SalesVault.json')
const INVESTMENT_POSITION_ABI = loadAbi('InvestmentPosition.json')
const PRIZE_POOL_ABI = loadAbi('PrizePool.json')          // core (lottery) PrizePool
const GLC_ABI = loadAbi('GreatLottoCoin.json')
const SCRATCH_NFT_ABI = loadAbi('ScratchCardNFT.json')
const SCRATCHCARD_ABI = loadAbi('ScratchCard.json')                 // getCardOverview
const SCRATCH_PRIZEPOOL_ABI = loadAbi('ScratchCardPrizePool.json')  // getPrizePool (separate pool)

const C = addresses.contracts
const GLC = addresses.payToken.GLC
const USDC = addresses.payToken.USDC                       // real forked Arbitrum USDC (6 dec)

const ERC20_ABI = [
  { type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'a', type: 'address' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'allowance', stateMutability: 'view', inputs: [{ name: 'o', type: 'address' }, { name: 's', type: 'address' }], outputs: [{ type: 'uint256' }] },
]

const ZERO = '0x0000000000000000000000000000000000000000'

const read = (address, abi, functionName, args = []) => {
  const { publicClient } = makeClients()
  return publicClient.readContract({ address, abi, functionName, args })
}

// ---- GLC (test coin: TEST_ACCOUNT holds DEFAULT_ADMIN_ROLE → can mintFor) ----

const MINT_ABI = [
  { type: 'function', name: 'mintFor', stateMutability: 'nonpayable', inputs: [{ name: 'recipient', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [{ type: 'bool' }] },
]

export async function mintGLC(to, amountWei) {
  const { walletClient, publicClient } = makeClients()
  const hash = await walletClient.writeContract({ address: GLC, abi: MINT_ABI, functionName: 'mintFor', args: [to, amountWei] })
  await publicClient.waitForTransactionReceipt({ hash })
}

export const glcBalance = (addr) => read(GLC, GLC_ABI, 'balanceOf', [addr])
export const usdcBalance = (addr) => read(USDC, ERC20_ABI, 'balanceOf', [addr])
// Allowance the payer has granted a spender (for spender-correctness assertions in the pay matrix).
export const glcAllowance = (owner, spender) => read(GLC, ERC20_ABI, 'allowance', [owner, spender])
export const usdcAllowance = (owner, spender) => read(USDC, ERC20_ABI, 'allowance', [owner, spender])

// ---- Deterministic allowance control (pay-widget spec) --------------------------------------
//
// The chain is shared + serial with NO per-test reset, and the unified approve path grants the
// FULL balance — so once a coin is approved, later cases silently hit the "allowance already
// enough" branch instead of re-running approve/permit. `setAllowance(...,0)` re-arms the
// approve/permit branch (and makes the increase-allowance button appear); `setAllowance(...,huge)`
// forces the skip branch. Signs as the OWNER (per-account key), not just the unlocked #0 — buyer
// flows must approve as #1.
const COIN_ADDR = { GLC, USDC }
const APPROVE_ABI = [
  { type: 'function', name: 'approve', stateMutability: 'nonpayable', inputs: [{ name: 's', type: 'address' }, { name: 'v', type: 'uint256' }], outputs: [{ type: 'bool' }] },
]

// Resolve the ERC20 approve spender for a coin, mirroring the app's getApproveSpender /
// getScratchCardApproveSpender: USDC → the GLC contract (it mints via coin.mint); GLC → the
// collecting PrizePool (the lottery pool and scratchcard pool are SEPARATE contracts).
export function approveSpender(coin, scope = 'lottery') {
  if (coin === 'USDC') return C.GreatCoinContractAddress
  return scope === 'scratch' ? C.ScratchCardPrizePoolContractAddress : C.PrizePoolContractAddress
}

export async function setAllowance(coin, ownerPrivKey, spender, valueWei) {
  const { walletClient, publicClient } = makeClients(ANVIL_RPC, ownerPrivKey)
  const hash = await walletClient.writeContract({
    address: COIN_ADDR[coin], abi: APPROVE_ABI, functionName: 'approve', args: [spender, valueWei],
  })
  await publicClient.waitForTransactionReceipt({ hash })
}

// ---- SalesChannel ----

export const readChannelPending = (chnId) => read(C.SalesChannelContractAddress, SALES_CHANNEL_ABI, 'pendingOf', [chnId])
export const readChannelAccrued = (chnId) => read(C.SalesChannelContractAddress, SALES_CHANNEL_ABI, 'accruedOf', [chnId])
export const readChannelWithdrawn = (chnId) => read(C.SalesChannelContractAddress, SALES_CHANNEL_ABI, 'withdrawnOf', [chnId])
export const readChannelCount = () => read(C.SalesChannelContractAddress, SALES_CHANNEL_ABI, 'getChannelCount')

export async function readChannelByAddr(addr) {
  const [chnId, name] = await read(C.SalesChannelContractAddress, SALES_CHANNEL_ABI, 'getChannelByAddr', [addr])
  return { chnId, name }
}
export async function readChannelById(id) {
  const [addr, name] = await read(C.SalesChannelContractAddress, SALES_CHANNEL_ABI, 'getChannelById', [id])
  return { addr, name, exists: addr && addr !== ZERO }
}

// ---- SalesVault (ERC4626) ----

export const readVaultAssets = () => read(C.SalesVaultContractAddress, SALES_VAULT_ABI, 'totalAssets')
export const readVaultTotalSupply = () => read(C.SalesVaultContractAddress, SALES_VAULT_ABI, 'totalSupply')
export const readVaultShares = (addr) => read(C.SalesVaultContractAddress, SALES_VAULT_ABI, 'balanceOf', [addr])
export const readPreviewRedeem = (shares) => read(C.SalesVaultContractAddress, SALES_VAULT_ABI, 'previewRedeem', [shares])
// maxDeposit == what the deposit form's MAX button fills (formatUnits round-trips exactly, so the
// UI deposits exactly this many asset-wei); previewDeposit == the shares that deposit will mint
// (matches OZ ERC4626 deposit rounding). Together they let the deposit leg assert an EXACT delta.
export const readMaxDeposit = (addr) => read(C.SalesVaultContractAddress, SALES_VAULT_ABI, 'maxDeposit', [addr])
export const readPreviewDeposit = (assets) => read(C.SalesVaultContractAddress, SALES_VAULT_ABI, 'previewDeposit', [assets])
export const readVaultValue = async (addr) => {
  const shares = await readVaultShares(addr)
  return read(C.SalesVaultContractAddress, SALES_VAULT_ABI, 'convertToAssets', [shares])
}

// ---- core (lottery) PrizePool aggregate pools (payout-source assertions) ----

export const readContractPool = () => read(C.PrizePoolContractAddress, PRIZE_POOL_ABI, 'getContractPool')
export const readTotalPoolRemaining = () => read(C.PrizePoolContractAddress, PRIZE_POOL_ABI, 'getTotalPoolRemaining')
export const readTotalDebt = () => read(C.PrizePoolContractAddress, PRIZE_POOL_ABI, 'getTotalDebt')
export const readDebt = (tokenId) => read(C.PrizePoolContractAddress, PRIZE_POOL_ABI, 'getDebt', [tokenId])
// Unclaimed soft-pay balance for a user (my-tickets pending-payout banner ↔ chain).
export const readLottoPendingPayout = (user) => read(C.PrizePoolContractAddress, PRIZE_POOL_ABI, 'pendingPayoutOf', [user])

// ---- ScratchCard single-card pool + overview ----

// getPrizePool lives on the SEPARATE ScratchCard PrizePool (not the ScratchCard entry contract).
export const readScratchPrizePool = (tokenId) => read(C.ScratchCardPrizePoolContractAddress, SCRATCH_PRIZEPOOL_ABI, 'getPrizePool', [tokenId])
export const readScratchPendingPayout = (user) => read(C.ScratchCardPrizePoolContractAddress, SCRATCH_PRIZEPOOL_ABI, 'pendingPayoutOf', [user])
export const readCardOverview = (tokenId) => read(C.ScratchCardContractAddress, SCRATCHCARD_ABI, 'getCardOverview', [tokenId])

// ---- creator sale-earnings ledger (pull payment; all wei / GLC 18-dec) ----
export const readCreatorPending = (tokenId) => read(C.ScratchCardPrizePoolContractAddress, SCRATCH_PRIZEPOOL_ABI, 'creatorPendingOf', [tokenId])
export const readCreatorAccrued = (tokenId) => read(C.ScratchCardPrizePoolContractAddress, SCRATCH_PRIZEPOOL_ABI, 'creatorAccruedOf', [tokenId])
export const readCreatorWithdrawn = (tokenId) => read(C.ScratchCardPrizePoolContractAddress, SCRATCH_PRIZEPOOL_ABI, 'creatorWithdrawnOf', [tokenId])
export const readCreatorTotalAccrued = () => read(C.ScratchCardPrizePoolContractAddress, SCRATCH_PRIZEPOOL_ABI, 'creatorTotalAccrued', [])
export const readCreatorTotalWithdrawn = () => read(C.ScratchCardPrizePoolContractAddress, SCRATCH_PRIZEPOOL_ABI, 'creatorTotalWithdrawn', [])
// benefit rates (permille) — compute the exact retained creator net with the same integer floors as the contract
export const readScratchChannelRate = () => read(C.ScratchCardPrizePoolContractAddress, SCRATCH_PRIZEPOOL_ABI, 'channelBenefitRate', [])
export const readScratchSellRate = () => read(C.ScratchCardPrizePoolContractAddress, SCRATCH_PRIZEPOOL_ABI, 'sellBenefitRate', [])

// ---- InvestmentPosition + PrizePool benefit ----

export const readPositionBenefit = (id) => read(C.PrizePoolContractAddress, PRIZE_POOL_ABI, 'getAccruedBenefit', [id])
export const readPosition = (id) => read(C.InvestmentPositionContractAddress, INVESTMENT_POSITION_ABI, 'getPosition', [id])
export async function readPositionsByOwner(owner) {
  const [ids, positions] = await read(C.InvestmentPositionContractAddress, INVESTMENT_POSITION_ABI, 'getPositionsByOwner', [owner, 0n, 20n])
  return { ids: [...ids], positions: [...positions] }
}

// ---- ScratchCardNFT held/ticket counts ----

export const readCardBalance = (owner, tokenId) => read(C.ScratchCardNFTContractAddress, SCRATCH_NFT_ABI, 'balanceOf', [owner, tokenId])
export const readTicketsCount = (owner) => read(C.ScratchCardNFTContractAddress, SCRATCH_NFT_ABI, 'balanceOfTickets', [owner])

// Poll a read until `pred(value)` is true (profit accrual / state settles a tick after the tx).
// On timeout THROW with the last observed value (TEST-PLAN C.4) — a silent return-of-last made
// the downstream expect() the point of failure, hiding that the poll never converged.
export async function waitFor(readFn, pred, { timeoutMs = 20_000, intervalMs = 400, label = '' } = {}) {
  const deadline = Date.now() + timeoutMs
  let last
  while (Date.now() < deadline) {
    last = await readFn()
    if (pred(last)) return last
    await new Promise((r) => setTimeout(r, intervalMs))
  }
  throw new Error(`waitFor timed out after ${timeoutMs}ms${label ? ` [${label}]` : ''}; last value = ${last}`)
}
