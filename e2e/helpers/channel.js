// Channel discovery + idempotent registration. An address owns at most ONE channel
// (getChannelByAddr is keyed by address), so ensureChannelRegistered is safe to call
// repeatedly — it returns the existing chnId or registers once via a direct viem write.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { makeClients } from '../setup/chain.js'
import { addresses } from '../fixtures/wallet.js'
import { readChannelByAddr } from './onchain.js'

const ABI_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'app', 'abi')
const SALES_CHANNEL_ABI = JSON.parse(readFileSync(join(ABI_DIR, 'SalesChannel.json'), 'utf8')).abi
const CHANNEL = addresses.contracts.SalesChannelContractAddress

// Far-future deadline (hardhat sentinel; the app uses 1e16 on 31337).
const FAR_DEADLINE = 10n ** 16n

export async function channelIdOf(addr = addresses.testAccount) {
  const { chnId } = await readChannelByAddr(addr)
  return chnId // 0n when not registered
}

// Register the test account's channel if it has none; return its chnId either way.
export async function ensureChannelRegistered(name = 'E2E Channel', addr = addresses.testAccount) {
  const existing = await channelIdOf(addr)
  if (existing > 0n) return existing
  const { walletClient, publicClient } = makeClients()
  const hash = await walletClient.writeContract({
    address: CHANNEL, abi: SALES_CHANNEL_ABI, functionName: 'registerChannel', args: [name, FAR_DEADLINE],
  })
  await publicClient.waitForTransactionReceipt({ hash })
  return channelIdOf(addr)
}
