import { describe, it, expect, vi } from 'vitest'

import {
    toPythChainId,
    fetchRevelation,
    simulateReveal,
    buildRevealCall,
    PYTH_CHAIN_ID_MAP,
    REVEAL_GAS_LADDER,
} from '../manualReveal'

describe('toPythChainId (managed map — locked for regression)', () => {
    it('maps known deployment chains', () => {
        expect(toPythChainId(8453)).toBe('base')
        expect(toPythChainId(42161)).toBe('arbitrum')
        expect(toPythChainId(84532)).toBe('base-sepolia')
        expect(toPythChainId(421614)).toBe('arbitrum-sepolia')
        expect(toPythChainId(10)).toBe('optimism')
        expect(toPythChainId(11155420)).toBe('optimism-sepolia')
        expect(toPythChainId(130)).toBe('unichain')
        expect(toPythChainId(1301)).toBe('unichain-sepolia')
    })
    it('returns null for chains without fortuna (e.g. local 31337)', () => {
        expect(toPythChainId(31337)).toBeNull()
        expect(toPythChainId(999999)).toBeNull()
    })
    it('map only contains the supported testnets/mainnets', () => {
        expect(Object.keys(PYTH_CHAIN_ID_MAP).sort()).toEqual(
            ['10', '11155420', '130', '1301', '42161', '421614', '8453', '84532'],
        )
    })
})

describe('fetchRevelation', () => {
    it('throws when there is no fortuna chain id', async () => {
        await expect(fetchRevelation({ pythChainId: null, seq: 1, provider: '0xp' })).rejects.toThrow(/no fortuna/)
    })

    it('queries the right url (pyth chain string + seq + provider) and returns the hex revelation', async () => {
        const fetchImpl = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ value: { encoding: 'hex', data: '0xdeadbeef' } }),
        })
        const out = await fetchRevelation({ pythChainId: 'base', seq: 77n, provider: '0xProv', fetchImpl })
        expect(out).toEqual({ providerRevelation: '0xdeadbeef' })
        const calledUrl = fetchImpl.mock.calls[0][0]
        expect(calledUrl).toContain('/v1/chains/base/revelations/77')
        expect(calledUrl).toContain('provider=0xProv')
    })

    it('throws on non-OK response', async () => {
        const fetchImpl = vi.fn().mockResolvedValue({ ok: false, status: 404 })
        await expect(fetchRevelation({ pythChainId: 'base', seq: 1, provider: '0xp', fetchImpl })).rejects.toThrow(/404/)
    })

    it('throws when revelation hex is missing', async () => {
        const fetchImpl = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ value: {} }) })
        await expect(fetchRevelation({ pythChainId: 'base', seq: 1, provider: '0xp', fetchImpl })).rejects.toThrow(/missing hex/)
    })
})

describe('simulateReveal (gas escalation)', () => {
    const base = {
        config: {}, entropyAddress: '0xentropy', provider: '0xprov', seq: 5n,
        userRandomNumber: '0xrand', providerRevelation: '0xrev',
    }

    it('returns the first passing gas rung with ×1.5 headroom', async () => {
        const simulateFn = vi.fn().mockResolvedValue({ request: { ok: true } })
        const out = await simulateReveal({ ...base, simulateFn })
        // first ladder rung is 1_000_000 → ×1.5 = 1_500_000
        expect(out.gas).toBe(1_500_000n)
        expect(simulateFn).toHaveBeenCalledTimes(1)
    })

    it('escalates past OOG rungs until one passes', async () => {
        const simulateFn = vi.fn()
            .mockRejectedValueOnce(new Error('out of gas'))
            .mockResolvedValueOnce({ request: { ok: true } })
        const out = await simulateReveal({ ...base, simulateFn })
        // second rung 1_500_000 → ×1.5 = 2_250_000
        expect(out.gas).toBe(2_250_000n)
        expect(simulateFn).toHaveBeenCalledTimes(2)
    })

    it('throws the last error when every rung fails (deterministic revert)', async () => {
        const simulateFn = vi.fn().mockRejectedValue(new Error('execution reverted: bad state'))
        await expect(simulateReveal({ ...base, simulateFn })).rejects.toThrow(/bad state/)
        expect(simulateFn).toHaveBeenCalledTimes(REVEAL_GAS_LADDER.length)
    })

    it('passes the original request randomNumber (userRandomNumber) into the sim args', async () => {
        const simulateFn = vi.fn().mockResolvedValue({ request: {} })
        await simulateReveal({ ...base, simulateFn })
        const callArgs = simulateFn.mock.calls[0][1].args
        expect(callArgs).toEqual(['0xprov', 5n, '0xrand', '0xrev'])
    })
})

describe('buildRevealCall', () => {
    it('builds a revealWithCallback write request with SDK-aligned arg order', () => {
        const call = buildRevealCall({
            entropyAddress: '0xentropy', provider: '0xprov', seq: 9n,
            userRandomNumber: '0xrand', providerRevelation: '0xrev', gas: 2_000_000n,
        })
        expect(call.address).toBe('0xentropy')
        expect(call.functionName).toBe('revealWithCallback')
        expect(call.args).toEqual(['0xprov', 9n, '0xrand', '0xrev'])
        expect(call.gas).toBe(2_000_000n)
    })
})
