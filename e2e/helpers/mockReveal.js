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
  // Simulate a failed Pyth callback: marks the request CALLBACK_FAILED (keeps the request) so the
  // UI shows 'recoverable' and the contract's retryRequest is allowed — no time manipulation.
  { type: 'function', name: 'markCallbackFailed', stateMutability: 'nonpayable', inputs: [{ name: 'seq', type: 'uint64' }], outputs: [] },
]

// RequestRetried is emitted by EntropyConsumerBase.retryRequest (carries the new sequenceNumber).
// The first three params are INDEXED (must match the ABI exactly or the log won't decode).
const REQUEST_RETRIED_ABI = [{
  type: 'event', name: 'RequestRetried', inputs: [
    { name: 'oldSequenceNumber', type: 'uint64', indexed: true },
    { name: 'newSequenceNumber', type: 'uint64', indexed: true },
    { name: 'requester', type: 'address', indexed: true },
    { name: 'oldFee', type: 'uint128', indexed: false },
    { name: 'newFee', type: 'uint128', indexed: false },
  ],
}]

const RANDOM = `0x${'11'.repeat(32)}`

const FLOWS = {
  scratchcard: {
    abi: SCRATCHCARD_ABI,
    eventName: 'ScratchCardDrawRequested',
    mock: () => addresses.mockEntropy.scratchcard,
    firstArg: () => addresses.contracts.ScratchCardContractAddress, // requester
    contract: () => addresses.contracts.ScratchCardContractAddress, // emitting contract (log filter)
  },
  lottery: {
    abi: GREATLOTTO_ABI,
    eventName: 'LottoDrawRequested',
    mock: () => addresses.mockEntropy.core,
    firstArg: () => addresses.entropy.entropyProvider, // provider
    contract: () => addresses.contracts.GreatLottoContractAddress, // emitting contract (log filter)
  },
}

// Poll logs from `fromBlock` until the draw-request event shows up; return its sequenceNumber.
async function waitForSequence({ flow, fromBlock, timeoutMs = 30_000 }) {
  const { publicClient } = makeClients()
  const cfg = FLOWS[flow]
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    // Scope to the emitting contract so we never pick up a same-signature event from the other flow.
    const logs = await publicClient.getLogs({ address: cfg.contract(), fromBlock, toBlock: 'latest' })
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

// Return the draw-request sequenceNumber at/after `fromBlock` WITHOUT revealing (for retry tests
// that leave a request pending on purpose).
export async function getRequestSeq({ flow, fromBlock }) {
  return waitForSequence({ flow, fromBlock })
}

// Reveal a SPECIFIC sequenceNumber (e.g. the newSeq emitted by RequestRetried, which is not the
// domain *DrawRequested event fulfillDraw scans for).
export async function revealSeq({ flow, seq }) {
  const { publicClient, walletClient } = makeClients()
  const cfg = FLOWS[flow]
  const hash = await walletClient.writeContract({
    address: cfg.mock(), abi: MOCK_REVEAL_ABI, functionName: 'mockReveal',
    args: [cfg.firstArg(), seq, RANDOM],
  })
  await publicClient.waitForTransactionReceipt({ hash })
}

// Simulate a failed Pyth callback for `seq` (→ UI 'recoverable', contract allows retryRequest).
export async function markCallbackFailed({ flow, seq }) {
  const { publicClient, walletClient } = makeClients()
  const hash = await walletClient.writeContract({
    address: FLOWS[flow].mock(), abi: MOCK_REVEAL_ABI, functionName: 'markCallbackFailed', args: [seq],
  })
  await publicClient.waitForTransactionReceipt({ hash })
}

// Poll RequestRetried logs from `fromBlock`; return the newSequenceNumber of the latest retry.
export async function waitForRetriedSeq({ fromBlock, contractAddress, timeoutMs = 30_000 }) {
  const { publicClient } = makeClients()
  const addr = contractAddress ?? addresses.contracts.ScratchCardContractAddress
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const logs = await publicClient.getLogs({ address: addr, fromBlock, toBlock: 'latest' })
    const parsed = parseEventLogs({ abi: REQUEST_RETRIED_ABI, logs, eventName: 'RequestRetried' })
    if (parsed.length) return parsed[parsed.length - 1].args.newSequenceNumber
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error(`[mockReveal] no RequestRetried found within ${timeoutMs}ms`)
}
