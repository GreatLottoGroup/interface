import { describe, it, expect } from 'vitest'

import { generateUserRandomNumber } from '../userRandom'

describe('generateUserRandomNumber', () => {
    it('returns a 0x-prefixed 32-byte hex', () => {
        const v = generateUserRandomNumber()
        expect(v).toMatch(/^0x[0-9a-f]{64}$/)
    })

    it('is non-zero', () => {
        for (let i = 0; i < 20; i++) {
            expect(BigInt(generateUserRandomNumber())).not.toBe(0n)
        }
    })

    it('produces different values across calls', () => {
        expect(generateUserRandomNumber()).not.toBe(generateUserRandomNumber())
    })

    it('throws when no WebCrypto context is available (SSR guard)', () => {
        const original = globalThis.crypto
        // Simulate an SSR environment with no crypto.getRandomValues.
        Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true })
        try {
            expect(() => generateUserRandomNumber()).toThrow(/browser crypto context/)
        } finally {
            Object.defineProperty(globalThis, 'crypto', { value: original, configurable: true })
        }
    })
})
