import { toHex } from 'viem'

/**
 * Generate a 32-byte CSPRNG random number for Pyth Entropy V2 `userRandomNumber`.
 *
 * Contract enforces `userRandomNumber != bytes32(0)`. We use crypto.getRandomValues
 * (CSPRNG) and re-roll if (statistically impossible but) all-zero is produced.
 *
 * @returns {`0x${string}`} 32-byte hex string suitable for passing to draw / buyAndDraw
 */
export function generateUserRandomNumber() {
    const buf = new Uint8Array(32);
    while (true) {
        crypto.getRandomValues(buf);
        if (buf.some((b) => b !== 0)) break;
    }
    return toHex(buf);
}

/** @returns {boolean} true iff hex represents a non-zero 32-byte value */
export function isValidUserRandomNumber(hex) {
    if (typeof hex !== 'string' || !hex.startsWith('0x')) return false;
    if (hex.length !== 66) return false;
    return /^0x[0-9a-fA-F]+$/.test(hex) && BigInt(hex) !== 0n;
}
