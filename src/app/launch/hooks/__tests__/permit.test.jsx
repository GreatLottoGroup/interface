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
})
