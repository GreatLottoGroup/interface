import { describe, it, expect } from 'vitest'

import { generateUserRandomNumber, isValidUserRandomNumber } from '../userRandom'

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

describe('isValidUserRandomNumber', () => {
    it('accepts a freshly generated value', () => {
        expect(isValidUserRandomNumber(generateUserRandomNumber())).toBe(true)
    })

    it('rejects the all-zero value', () => {
        expect(isValidUserRandomNumber('0x' + '0'.repeat(64))).toBe(false)
    })

    it('rejects wrong length', () => {
        expect(isValidUserRandomNumber('0x1234')).toBe(false)
    })

    it('rejects non-hex and non-0x', () => {
        expect(isValidUserRandomNumber('zzzz')).toBe(false)
        expect(isValidUserRandomNumber('0x' + 'g'.repeat(64))).toBe(false)
        expect(isValidUserRandomNumber(null)).toBe(false)
        expect(isValidUserRandomNumber(123)).toBe(false)
    })
})
