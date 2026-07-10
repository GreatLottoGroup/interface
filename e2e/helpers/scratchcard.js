// Read the newest scratchcard tokenId created by an address, via the NFT's
// creator enumeration (balanceOfCardsByCreator + tokenOfCreatorByIndex).
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { maxUint256 } from 'viem'
import { makeClients, TEST_PRIVATE_KEY_2 } from '../setup/chain.js'
import { addresses } from '../fixtures/wallet.js'

const ABI_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'app', 'abi')
const loadAbi = (name) => { const j = JSON.parse(readFileSync(join(ABI_DIR, name), 'utf8')); return j.abi || j }
// Merged ABI so custom errors raised by the NFT during issue decode cleanly.
const SCRATCH_WRITE_ABI = [...loadAbi('ScratchCard.json'), ...loadAbi('ScratchCardNFT.json')]

const NFT_ABI = [
  { type: 'function', name: 'balanceOfCardsByCreator', stateMutability: 'view', inputs: [{ name: 'creator', type: 'address' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'tokenOfCreatorByIndex', stateMutability: 'view', inputs: [{ name: 'creator', type: 'address' }, { name: 'index', type: 'uint256' }], outputs: [{ type: 'uint256' }] },
]

const ERC20_APPROVE_ABI = [
  { type: 'function', name: 'approve', stateMutability: 'nonpayable', inputs: [{ name: 's', type: 'address' }, { name: 'a', type: 'uint256' }], outputs: [{ type: 'bool' }] },
]

function nftAddr() {
  return addresses.contracts.ScratchCardNFTContractAddress
}

// Mint a scratch card directly via viem as the owner (#0) — used to set up cards for draw specs
// that run as the independent buyer (#1). price/prize in WHOLE tokens (contract scales). Pays GLC.
// Returns the new tokenId.
export async function mintCardViem({ price = 1n, quantity = 10n, awards = [[1n, 9n]], name = 'E2E draw card' } = {}) {
  const { walletClient, publicClient } = makeClients()
  const glc = addresses.payToken.GLC
  const spender = addresses.contracts.ScratchCardPrizePoolContractAddress
  const scratch = addresses.contracts.ScratchCardContractAddress
  // approve GLC → scratch PrizePool (covers the upfront prize-pool pull)
  const ap = await walletClient.writeContract({ address: glc, abi: ERC20_APPROVE_ABI, functionName: 'approve', args: [spender, maxUint256] })
  await publicClient.waitForTransactionReceipt({ hash: ap })
  const before = await cardCountOf(addresses.testAccount)
  const tx = await walletClient.writeContract({
    address: scratch, abi: SCRATCH_WRITE_ABI, functionName: 'issueScratchCard',
    args: [{ name, image: '', description: '', price, quantity, awards, payToken: glc, deadline: 10n ** 16n, hue: 0 }],
  })
  await publicClient.waitForTransactionReceipt({ hash: tx })
  return waitForNewCard(before)
}

// Buy `quantity` of a card via viem as an INDEPENDENT buyer (#1 by default) — isolates the
// creator's (#0) GLC balance so "creator not paid on buy" can be asserted exactly. Pays GLC.
export async function buyCardViem({ tokenId, quantity = 1n, channelId = 0n, buyerKey = TEST_PRIVATE_KEY_2 } = {}) {
  const { walletClient, publicClient } = makeClients(undefined, buyerKey)
  const glc = addresses.payToken.GLC
  const spender = addresses.contracts.ScratchCardPrizePoolContractAddress
  const scratch = addresses.contracts.ScratchCardContractAddress
  const ap = await walletClient.writeContract({ address: glc, abi: ERC20_APPROVE_ABI, functionName: 'approve', args: [spender, maxUint256] })
  await publicClient.waitForTransactionReceipt({ hash: ap })
  const tx = await walletClient.writeContract({
    address: scratch, abi: SCRATCH_WRITE_ABI, functionName: 'buyScratchCard',
    args: [{ tokenId, quantity, payToken: glc, channelId, deadline: 10n ** 16n }],
  })
  await publicClient.waitForTransactionReceipt({ hash: tx })
}

export async function cardCountOf(creator = addresses.testAccount) {
  const { publicClient } = makeClients()
  return publicClient.readContract({
    address: nftAddr(), abi: NFT_ABI, functionName: 'balanceOfCardsByCreator', args: [creator],
  })
}

export async function latestCardTokenId(creator = addresses.testAccount) {
  const { publicClient } = makeClients()
  const count = await cardCountOf(creator)
  if (count === 0n) throw new Error('creator has no cards')
  return publicClient.readContract({
    address: nftAddr(), abi: NFT_ABI, functionName: 'tokenOfCreatorByIndex', args: [creator, count - 1n],
  })
}

// The most-recent `n` card tokenIds created by `creator` (newest last), via creator enumeration.
export async function recentCardTokenIds(n, creator = addresses.testAccount) {
  const { publicClient } = makeClients()
  const count = Number(await cardCountOf(creator))
  const start = Math.max(0, count - n)
  const idx = Array.from({ length: count - start }, (_, i) => BigInt(start + i))
  return Promise.all(idx.map((i) => publicClient.readContract({
    address: nftAddr(), abi: NFT_ABI, functionName: 'tokenOfCreatorByIndex', args: [creator, i],
  })))
}

// Poll until the creator's card count grows past `beforeCount`, then return the new tokenId.
export async function waitForNewCard(beforeCount, { creator = addresses.testAccount, timeoutMs = 30_000 } = {}) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if ((await cardCountOf(creator)) > beforeCount) return latestCardTokenId(creator)
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error('[scratchcard] new card did not appear in time')
}

// ---- UI-driving helper (Playwright page) ----
// From the my-cards WAITING tab, open a held card's DrawGate and fire the batched draw by
// activating the scratch gesture's keyboard-accessible reveal button. A real canvas
// scratch-drag (>55% erased) isn't reliably simulable headless, so we drive the a11y
// fallback trigger (data-testid card-action-draw-confirm) — same onReveal → draw path.
export async function drawHeldViaGate(page, { tokenId, all = true } = {}) {
  const card = tokenId != null
    ? page.locator(`[data-testid="scratch-card"][data-token-id="${tokenId}"]`)
    : page.locator('[data-testid="scratch-card"]').first()
  await card.getByTestId('card-action-open-gate').click()
  if (all) await page.getByRole('button', { name: /^all \(/i }).click()
  // dispatchEvent bypasses the sr-only visibility gate (focus-CSS un-hides it for real users).
  await page.getByTestId('card-action-draw-confirm').dispatchEvent('click')
}
