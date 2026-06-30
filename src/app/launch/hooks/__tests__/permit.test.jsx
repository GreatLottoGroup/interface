import { describe, it, expect, vi, beforeEach } from 'vitest'

const signSpy = vi.fn(async () => '0xsignature')
vi.mock('@/launch/hooks/write', () => ({
    default: () => ({ sign: signSpy, error: null, isLoading: false, isSuccess: false }),
}))

const readImpl = vi.fn()
const getChainIdMock = vi.fn(() => 31337)
vi.mock('wagmi/actions', () => ({
    readContract: (_cfg, req) => readImpl(req),
    getChainId: () => getChainIdMock(),
}))

import { renderHookWithProviders } from '../../../../../test/renderWithProviders'
import usePermit from '../permit'

const TOKEN = '0x1234567890abcdef1234567890abcdef12345678'

beforeEach(() => {
    signSpy.mockClear()
    readImpl.mockReset()
    getChainIdMock.mockClear()
})

describe('usePermit.getSignMessage (EIP-2612)', () => {
    it('builds the Permit typed-data domain + message from on-chain reads', async () => {
        // name, version, nonce
        readImpl
            .mockResolvedValueOnce('USD Coin')   // name
            .mockResolvedValueOnce('2')          // version
            .mockResolvedValueOnce(3n)           // nonce
        const { result } = renderHookWithProviders(() => usePermit(), { chainId: 31337 })

        const sig = await result.current.getSignMessage(TOKEN, '0xspender', 500n, 9999n)
        expect(sig).toBe('0xsignature')

        const arg = signSpy.mock.calls[0][0]
        expect(arg.primaryType).toBe('Permit')
        expect(arg.domain).toMatchObject({ name: 'USD Coin', version: '2', chainId: 31337, verifyingContract: TOKEN })
        expect(arg.message).toMatchObject({ spender: '0xspender', value: 500n, nonce: 3n, deadline: 9999n })
        // owner is the connected account (undefined under the non-connected mock connector);
        // assert the field is threaded through rather than its concrete value.
        expect('owner' in arg.message).toBe(true)
        expect(arg.account).toBe(arg.message.owner)
    })

    it('defaults version to "1" when the token returns an empty version', async () => {
        readImpl
            .mockResolvedValueOnce('Token')  // name
            .mockResolvedValueOnce('')       // version → falsy → '1'
            .mockResolvedValueOnce(0n)       // nonce
        const { result } = renderHookWithProviders(() => usePermit(), { chainId: 31337 })

        await result.current.getSignMessage(TOKEN, '0xspender', 1n, 1n)
        expect(signSpy.mock.calls[0][0].domain.version).toBe('1')
    })

    // design D6: nonce is a fresh read (staleTime:0). Two permits in a row on the SAME hook
    // instance / same QueryClient must re-read the nonce — the second signature must use the
    // incremented on-chain nonce, NOT the first permit's cached value, or it would revert.
    it('does NOT reuse a cached nonce across consecutive permits (D6 fresh read)', async () => {
        // name/version are immutable (may be cached); nonce reads must go to chain each time.
        readImpl.mockImplementation((req) => {
            if (req.functionName === 'name') return Promise.resolve('USD Coin')
            if (req.functionName === 'version') return Promise.resolve('2')
            if (req.functionName === 'nonces') return Promise.resolve(nonceQueue.shift())
            return Promise.resolve(undefined)
        })
        const nonceQueue = [5n, 6n] // chain nonce after 1st permit increments 5 → 6

        const { result } = renderHookWithProviders(() => usePermit(), { chainId: 31337 })

        await result.current.getSignMessage(TOKEN, '0xspender', 1n, 1n)
        expect(signSpy.mock.calls[0][0].message.nonce).toBe(5n)

        await result.current.getSignMessage(TOKEN, '0xspender', 1n, 1n)
        // fresh read → 2nd nonce is 6n, not the cached 5n
        expect(signSpy.mock.calls[1][0].message.nonce).toBe(6n)

        // nonce was read from chain BOTH times (not served from cache)
        const nonceReads = readImpl.mock.calls.filter((c) => c[0].functionName === 'nonces')
        expect(nonceReads).toHaveLength(2)
    })
})
