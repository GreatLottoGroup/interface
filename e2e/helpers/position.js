// Investment-position discovery (mirrors scratchcard.js): count → waitForNew → latestId,
// via InvestmentPosition.getPositionsByOwner (the paged owner enumeration the UI also uses).
import { addresses } from '../fixtures/wallet.js'
import { readPositionsByOwner } from './onchain.js'

export async function positionCountOf(owner = addresses.testAccount) {
  const { ids } = await readPositionsByOwner(owner)
  return ids.length
}

export async function latestPositionId(owner = addresses.testAccount) {
  const { ids } = await readPositionsByOwner(owner)
  if (ids.length === 0) throw new Error('owner has no positions')
  return ids[ids.length - 1]
}

// Poll until the owner's position count grows past `beforeCount`, then return the new id.
export async function waitForNewPosition(beforeCount, { owner = addresses.testAccount, timeoutMs = 30_000 } = {}) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if ((await positionCountOf(owner)) > beforeCount) return latestPositionId(owner)
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error('[position] new position did not appear in time')
}
