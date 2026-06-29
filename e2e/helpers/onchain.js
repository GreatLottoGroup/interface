// On-chain read/write backbone for the E2E assertions. Money quantities and state-machine
// facts are read directly via viem (exact, race-free, decimal-safe) rather than scraped from
// formatted UI text. Writes (mintGLC) use the unlocked anvil test account.
//
// All ABIs load from the same src/app/abi/*.json the app uses (so they can't drift from the UI).
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { makeClients } from '../setup/chain.js'
import { addresses } from '../fixtures/wallet.js'

const ABI_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'app', 'abi')
const loadAbi = (name) => {
  const j = JSON.parse(readFileSync(join(ABI_DIR, name), 'utf8'))
  return j.abi || j
}

const SALES_CHANNEL_ABI = loadAbi('SalesChannel.json')
const SALES_VAULT_ABI = loadAbi('SalesVault.json')
const INVESTMENT_POSITION_ABI = loadAbi('InvestmentPosition.json')
const PRIZE_POOL_ABI = loadAbi('PrizePool.json')
const GLC_ABI = loadAbi('GreatLottoCoin.json')
const SCRATCH_NFT_ABI = loadAbi('ScratchCardNFT.json')

const C = addresses.contracts
const GLC = addresses.payToken.GLC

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
export const readVaultValue = async (addr) => {
  const shares = await readVaultShares(addr)
  return read(C.SalesVaultContractAddress, SALES_VAULT_ABI, 'convertToAssets', [shares])
}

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
export async function waitFor(readFn, pred, { timeoutMs = 20_000, intervalMs = 400 } = {}) {
  const deadline = Date.now() + timeoutMs
  let last
  while (Date.now() < deadline) {
    last = await readFn()
    if (pred(last)) return last
    await new Promise((r) => setTimeout(r, intervalMs))
  }
  return last
}
