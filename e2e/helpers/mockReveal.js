// Drives the Pyth callback locally: finds the on-chain draw-request event the UI just
// produced, then calls the matching MockEntropy.mockReveal to fulfill it (mints tickets /
// pays bonus), exactly as the real Pyth keeper would.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseEventLogs } from 'viem'
import { makeClients } from '../setup/chain.js'
import { addresses } from '../fixtures/wallet.js'

const ABI_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'app', 'abi')
const loadAbi = (name) => {
  const j = JSON.parse(readFileSync(join(ABI_DIR, name), 'utf8'))
  return j.abi || j
}
const SCRATCHCARD_ABI = loadAbi('ScratchCard.json')
const GREATLOTTO_ABI = loadAbi('GreatLotto.json')

const MOCK_REVEAL_ABI = [
  {
    type: 'function',
    name: 'mockReveal',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'a', type: 'address' }, // requester (scratchcard) or provider (lottery)
      { name: 'sequenceNumber', type: 'uint64' },
      { name: 'randomNumber', type: 'bytes32' },
    ],
    outputs: [],
  },
]

const RANDOM = `0x${'11'.repeat(32)}`

const FLOWS = {
  scratchcard: {
    abi: SCRATCHCARD_ABI,
    eventName: 'ScratchCardDrawRequested',
    mock: () => addresses.mockEntropy.scratchcard,
    firstArg: () => addresses.contracts.ScratchCardContractAddress, // requester
  },
  lottery: {
    abi: GREATLOTTO_ABI,
    eventName: 'LottoDrawRequested',
    mock: () => addresses.mockEntropy.core,
    firstArg: () => addresses.entropy.entropyProvider, // provider
  },
}

// Poll logs from `fromBlock` until the draw-request event shows up; return its sequenceNumber.
async function waitForSequence({ flow, fromBlock, timeoutMs = 30_000 }) {
  const { publicClient } = makeClients()
  const cfg = FLOWS[flow]
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const logs = await publicClient.getLogs({ fromBlock, toBlock: 'latest' })
    const parsed = parseEventLogs({ abi: cfg.abi, logs, eventName: cfg.eventName })
    if (parsed.length) return parsed[parsed.length - 1].args.sequenceNumber
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error(`[mockReveal] no ${cfg.eventName} found within ${timeoutMs}ms`)
}

/**
 * Fulfill the draw requested at/after `fromBlock`.
 * @param {{flow: 'scratchcard'|'lottery', fromBlock: bigint}} opts
 */
export async function fulfillDraw({ flow, fromBlock }) {
  const { publicClient, walletClient } = makeClients()
  const cfg = FLOWS[flow]
  const sequenceNumber = await waitForSequence({ flow, fromBlock })
  const hash = await walletClient.writeContract({
    address: cfg.mock(),
    abi: MOCK_REVEAL_ABI,
    functionName: 'mockReveal',
    args: [cfg.firstArg(), sequenceNumber, RANDOM],
  })
  await publicClient.waitForTransactionReceipt({ hash })
  return { sequenceNumber }
}

export async function currentBlock() {
  const { publicClient } = makeClients()
  return publicClient.getBlockNumber()
}
