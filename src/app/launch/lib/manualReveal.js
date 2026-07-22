import { parseAbiItem } from 'viem'
import { simulateContract } from 'wagmi/actions'

/**
 * Manual reveal recovery for stuck Pyth Entropy V2 draws — product-agnostic.
 *
 * When a draw is `recoverable` (timed out or CALLBACK_FAILED), most failures are
 * keeper-side OOG (the keeper's callback gas budget is fixed). The user can push
 * the draw through with a plain-gas tx calling Pyth `revealWithCallback`, reusing
 * the ORIGINAL request's randomNumber and supplying higher gas — WITHOUT paying a
 * new entropy fee. `retryRequest` (new fee) is only the fallback.
 *
 * Contract impact: zero. `EntropyConsumerBase.entropyCallback` only checks
 * `msg.sender == address(entropy)`, so a user-triggered reveal routes through the
 * same callback; and `if (!req.exists) return` makes late reveals idempotent.
 *
 * Ordering hazard (enforced by consumer UI, not here): manual reveal MUST come
 * before retryRequest. Once retryRequest runs, `_request[oldSeq]` is deleted and a
 * reveal on oldSeq is silently swallowed.
 */

// ── Managed constants (review item: keep fortuna URL + chainId map in one place) ──
//
// fortuna is Pyth's hosted revelation service. The {chain_id} path segment is the
// Pyth chainlist STRING id, NOT the EVM chainId.
// Source of truth: https://docs.pyth.network/entropy/chainlist — confirm these
// strings before mainnet launch; they are locked by a unit test for regression.
export const FORTUNA_BASE_URL = 'https://fortuna.dourolabs.app'

export const PYTH_CHAIN_ID_MAP = {
    8453: 'base',
    42161: 'arbitrum',
    84532: 'base-sepolia',
    421614: 'arbitrum-sepolia',
    10: 'optimism',
    11155420: 'optimism-sepolia',
    130: 'unichain',
    1301: 'unichain-sepolia',
    // 31337 (local hardhat/anvil) has no fortuna — recovery there is retry-only.
}

/** Gas-limit escalation ladder for the reveal simulation (wei of gas units). */
export const REVEAL_GAS_LADDER = [1_000_000n, 1_500_000n, 2_000_000n]

/** Minimal ABI item — IEntropyV2.json doesn't ship revealWithCallback. */
export const revealWithCallbackAbiItem = parseAbiItem(
    'function revealWithCallback(address provider, uint64 sequenceNumber, bytes32 userRandomNumber, bytes32 providerRevelation)'
)

/**
 * Map an EVM chainId to its Pyth chainlist string id.
 * @returns {string|null} null when the chain has no fortuna coverage (e.g. local).
 */
export function toPythChainId(evmChainId) {
    return PYTH_CHAIN_ID_MAP[Number(evmChainId)] ?? null
}

/**
 * Fetch the provider's revelation for a sequence from fortuna.
 *
 * IMPORTANT: query against the provider the request was made with (snapshotted on
 * the pending entry), NOT the current provider — owner may have rotated it.
 *
 * @param {{ pythChainId: string, seq: string|number|bigint, provider: string, baseUrl?: string, fetchImpl?: typeof fetch }} args
 * @returns {Promise<{ providerRevelation: `0x${string}` }>}
 * @throws when fortuna is unreachable, returns non-OK, or omits the revelation.
 */
export async function fetchRevelation({ pythChainId, seq, provider, baseUrl = FORTUNA_BASE_URL, fetchImpl }) {
    if (!pythChainId) throw new Error('manualReveal: no fortuna chain id for this network (recovery is retry-only here)')
    const doFetch = fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : null)
    if (!doFetch) throw new Error('manualReveal: no fetch implementation available')
    const seqStr = typeof seq === 'bigint' ? seq.toString() : String(seq)
    // provider is included as a query param so the service disambiguates revelations
    // when the request was bound to a now-rotated provider.
    const url = `${baseUrl}/v1/chains/${pythChainId}/revelations/${seqStr}${provider ? `?provider=${provider}` : ''}`
    const res = await doFetch(url)
    if (!res || !res.ok) {
        throw new Error(`manualReveal: fortuna returned ${res ? res.status : 'no response'} for seq ${seqStr}`)
    }
    const body = await res.json()
    const data = body?.value?.data ?? body?.data
    if (!data || typeof data !== 'string' || !data.startsWith('0x')) {
        throw new Error('manualReveal: fortuna response missing hex revelation')
    }
    return { providerRevelation: data }
}

/**
 * Simulate `revealWithCallback` at escalating gas limits until one passes,
 * returning the gas to submit with (the passing limit × 1.5 headroom).
 *
 * @param {{ config, entropyAddress, provider, seq, userRandomNumber, providerRevelation, account?, gasLadder?, simulateFn? }} args
 * @returns {Promise<{ gas: bigint, request: any }>}
 * @throws the last simulation error if every ladder rung fails (likely a
 *         deterministic business revert — retry won't help either).
 */
export async function simulateReveal({
    config, entropyAddress, provider, seq, userRandomNumber, providerRevelation,
    account, gasLadder = REVEAL_GAS_LADDER, simulateFn,
}) {
    const doSim = simulateFn ?? simulateContract
    const args = [provider, BigInt(seq), userRandomNumber, providerRevelation]
    let lastErr = null
    for (const gas of gasLadder) {
        try {
            const { request } = await doSim(config, {
                address: entropyAddress,
                abi: [revealWithCallbackAbiItem],
                functionName: 'revealWithCallback',
                args,
                gas,
                ...(account ? { account } : {}),
            })
            // ×1.5 headroom over the passing limit, integer math.
            return { gas: gas + gas / 2n, request }
        } catch (e) {
            lastErr = e
            // Keep escalating only while it looks like OOG / gas-bound; a clean
            // business revert will also throw here, and we surface it after the ladder.
        }
    }
    throw lastErr ?? new Error('manualReveal: simulation failed at all gas levels')
}

/**
 * Build the wagmi/viem write request for `revealWithCallback`. Pair with a write
 * hook to submit.
 */
export function buildRevealCall({ entropyAddress, provider, seq, userRandomNumber, providerRevelation, gas }) {
    return {
        address: entropyAddress,
        abi: [revealWithCallbackAbiItem],
        functionName: 'revealWithCallback',
        args: [provider, BigInt(seq), userRandomNumber, providerRevelation],
        ...(gas != null ? { gas } : {}),
    }
}
