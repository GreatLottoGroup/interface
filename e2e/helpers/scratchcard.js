// Read the newest scratchcard tokenId created by an address, via the NFT's
// creator enumeration (balanceOfCardsByCreator + tokenOfCreatorByIndex).
import { makeClients } from '../setup/chain.js'
import { addresses } from '../fixtures/wallet.js'

const NFT_ABI = [
  { type: 'function', name: 'balanceOfCardsByCreator', stateMutability: 'view', inputs: [{ name: 'creator', type: 'address' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'tokenOfCreatorByIndex', stateMutability: 'view', inputs: [{ name: 'creator', type: 'address' }, { name: 'index', type: 'uint256' }], outputs: [{ type: 'uint256' }] },
]

function nftAddr() {
  return addresses.contracts.ScratchCardNFTContractAddress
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

// Poll until the creator's card count grows past `beforeCount`, then return the new tokenId.
export async function waitForNewCard(beforeCount, { creator = addresses.testAccount, timeoutMs = 30_000 } = {}) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if ((await cardCountOf(creator)) > beforeCount) return latestCardTokenId(creator)
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error('[scratchcard] new card did not appear in time')
}
