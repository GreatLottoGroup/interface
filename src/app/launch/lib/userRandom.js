import { toHex } from 'viem'

/**
 * Generate a 32-byte CSPRNG random number for Pyth Entropy V2 `userRandomNumber`.
 *
 * `EntropyConsumerBase` enforces `userRandomNumber != bytes32(0)` on every
 * request / retry. We use crypto.getRandomValues (CSPRNG) and re-roll if the
 * (statistically impossible) all-zero value is produced.
 *
 * Product-agnostic: shared by scratchcard and lottery draw entrypoints.
 *
 * @returns {`0x${string}`} 32-byte hex string suitable for any draw / retry call
 * @throws {Error} when invoked in an environment without WebCrypto (SSR).
 */
export function generateUserRandomNumber() {
    // Defensive guard: this lib only runs in the browser. Static export shouldn't
    // reach this code path during build, but throw clearly if SSR ever does.
    if (typeof crypto === 'undefined' || typeof crypto.getRandomValues !== 'function') {
        throw new Error('generateUserRandomNumber requires a browser crypto context')
    }
    const buf = new Uint8Array(32)
    while (true) {
        crypto.getRandomValues(buf)
        if (buf.some((b) => b !== 0)) break
    }
    return toHex(buf)
}
