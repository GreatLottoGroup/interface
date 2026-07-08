// Viem-orchestrated lottery setup for the claimDebt spec: issue a ticket with numbers ENGINEERED
// to win a known low tier against the fixed MockEntropy seed, then requestDraw — bypassing the
// fragile two-grid ball picker. The user-facing claim is still driven through the UI.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { keccak256, encodePacked, maxUint256, parseEventLogs } from 'viem'
import { makeClients, TEST_PRIVATE_KEY_2, TEST_ACCOUNT_2 } from '../setup/chain.js'
import { addresses } from '../fixtures/wallet.js'

const ABI_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'app', 'abi')
const loadAbi = (n) => { const j = JSON.parse(readFileSync(join(ABI_DIR, n), 'utf8')); return j.abi || j }
const GREATLOTTO_ABI = loadAbi('GreatLotto.json')
const GREATLOTTO_NFT_ABI = loadAbi('GreatLottoNFT.json')
const ERC20_APPROVE = [{ type: 'function', name: 'approve', stateMutability: 'nonpayable', inputs: [{ name: 's', type: 'address' }, { name: 'a', type: 'uint256' }], outputs: [{ type: 'bool' }] }]

const RANDOM = `0x${'11'.repeat(32)}` // must match mockReveal.js RANDOM

// Mirror DrawUtils.getDrawNumberByEntropy: 6 unique front (1..46) + 1 back (1..16) from a seed.
export function drawNumbersFromSeed(randomNumber) {
  let seed = randomNumber, front = [], round = 0
  while (front.length < 6) {
    seed = keccak256(encodePacked(['bytes32', 'uint8'], [seed, round])); round++
    const n = Number(BigInt(seed) % 46n) + 1
    if (!front.includes(n)) front.push(n)
  }
  const back = Number(BigInt(keccak256(encodePacked(['bytes32', 'string'], [seed, 'back']))) % 16n) + 1
  return { front, back }
}

// Numbers for ONE standard group hitting EXACTLY 2 front + 0 back vs the fixed seed → prize tier
// "2-front" = 1 whole GLC (DrawUtils._prizeValue[2][0]). NumberUtils requires believe(胆) length
// < 6, so we use the Random shape: believe=[], drag=6 fronts (2 drawn + 4 not), back=1 non-drawn.
export function twoFrontWinNumbers() {
  const { front, back } = drawNumbersFromSeed(RANDOM)
  const nonFront = []
  for (let i = 1; i <= 46 && nonFront.length < 4; i++) if (!front.includes(i)) nonFront.push(i)
  const drag = [front[0], front[1], ...nonFront] // 6 fronts, exactly 2 of them drawn
  let red = 1; while (red === back) red++          // a red that misses the drawn back
  return [[[], drag, [red]]]
}

// Numbers that hit NOTHING vs the fixed seed (0 front, 0 back → prize 0). Used to top up the pool
// without winning (and drawn, so no held ticket leaks to later specs).
export function losingNumbers() {
  const { front, back } = drawNumbersFromSeed(RANDOM)
  const nonFront = []
  for (let i = 1; i <= 46 && nonFront.length < 6; i++) if (!front.includes(i)) nonFront.push(i)
  let red = 1; while (red === back) red++
  return [[[], nonFront, [red]]]
}

// Issue a lottery ticket as the buyer (#1) with `numbers`; returns the new ticket tokenId.
export async function issueLottoTicketViem(numbers) {
  const { walletClient, publicClient } = makeClients(undefined, TEST_PRIVATE_KEY_2)
  const glc = addresses.payToken.GLC
  const lotto = addresses.contracts.GreatLottoContractAddress
  const nft = addresses.contracts.GreatNftContractAddress
  const pool = addresses.contracts.PrizePoolContractAddress
  const ap = await walletClient.writeContract({ address: glc, abi: ERC20_APPROVE, functionName: 'approve', args: [pool, maxUint256] })
  await publicClient.waitForTransactionReceipt({ hash: ap })
  const tx = await walletClient.writeContract({
    address: lotto, abi: GREATLOTTO_ABI, functionName: 'issueTicket',
    args: [{ numbers, multiple: 1, token: glc, channelId: 0n, deadline: 10n ** 16n }],
  })
  await publicClient.waitForTransactionReceipt({ hash: tx })
  const bal = await publicClient.readContract({ address: nft, abi: GREATLOTTO_NFT_ABI, functionName: 'balanceOf', args: [TEST_ACCOUNT_2] })
  return publicClient.readContract({ address: nft, abi: GREATLOTTO_NFT_ABI, functionName: 'tokenOfOwnerByIndex', args: [TEST_ACCOUNT_2, bal - 1n] })
}

// Read the full on-chain Ticket struct (drawState, drawNumber, normalAward, topBonusAmount,
// count, multiple…) for per-field UI↔chain cross-checks in my-tickets specs.
export async function readLottoTicket(tokenId) {
  const { publicClient } = makeClients()
  const nft = addresses.contracts.GreatNftContractAddress
  return publicClient.readContract({ address: nft, abi: GREATLOTTO_NFT_ABI, functionName: 'getTicket', args: [tokenId] })
}

// requestDraw a held ticket as #1 (pays entropy fee); returns the LottoDrawRequested seq.
export async function requestDrawViem(tokenId) {
  const { walletClient, publicClient } = makeClients(undefined, TEST_PRIVATE_KEY_2)
  const lotto = addresses.contracts.GreatLottoContractAddress
  const fee = await publicClient.readContract({ address: lotto, abi: GREATLOTTO_ABI, functionName: 'getEntropyFee' })
  const fromBlock = await publicClient.getBlockNumber()
  const tx = await walletClient.writeContract({
    address: lotto, abi: GREATLOTTO_ABI, functionName: 'requestDraw',
    args: [tokenId, RANDOM], value: fee + fee / 2n,
  })
  await publicClient.waitForTransactionReceipt({ hash: tx })
  const logs = await publicClient.getLogs({ address: lotto, fromBlock, toBlock: 'latest' })
  const parsed = parseEventLogs({ abi: GREATLOTTO_ABI, logs, eventName: 'LottoDrawRequested' })
  return parsed[parsed.length - 1].args.sequenceNumber
}
