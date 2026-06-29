import { describe, it, expect } from 'vitest'
import { generateUserRandomNumber, isValidUserRandomNumber } from '../userRandom'

describe('generateUserRandomNumber', () => {
    it('returns 0x-prefixed 64-hex-char string', () => {
        const r = generateUserRandomNumber()
        expect(r).toMatch(/^0x[0-9a-f]{64}$/)
    })

    it('produces non-zero values (CSPRNG)', () => {
        for (let i = 0; i < 10; i++) {
            const r = generateUserRandomNumber()
            expect(BigInt(r)).not.toBe(0n)
        }
    })

    it('does not collide across calls', () => {
        const set = new Set()
        for (let i = 0; i < 50; i++) set.add(generateUserRandomNumber())
        expect(set.size).toBe(50)
    })

    it('throws without a WebCrypto context (SSR guard)', () => {
        const original = globalThis.crypto
        Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true })
        try {
            expect(() => generateUserRandomNumber()).toThrow(/browser crypto context/)
        } finally {
            Object.defineProperty(globalThis, 'crypto', { value: original, configurable: true })
        }
    })
})

describe('isValidUserRandomNumber', () => {
    it('accepts valid 32-byte non-zero hex', () => {
        expect(isValidUserRandomNumber('0x' + 'a'.repeat(64))).toBe(true)
    })
    it('rejects bytes32(0)', () => {
        expect(isValidUserRandomNumber('0x' + '0'.repeat(64))).toBe(false)
    })
    it('rejects wrong length', () => {
        expect(isValidUserRandomNumber('0x1234')).toBe(false)
    })
    it('rejects non-string / no 0x prefix / non-hex', () => {
        expect(isValidUserRandomNumber(null)).toBe(false)
        expect(isValidUserRandomNumber('1234')).toBe(false)
        expect(isValidUserRandomNumber('0xZZ' + 'a'.repeat(62))).toBe(false)
    })
})
