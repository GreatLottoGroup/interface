import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'

// Mutable inbound `?chn` + chainId for the mocked router / wagmi (mock* prefix lets the
// hoisted vi.mock factories reference them).
let mockChn = null
let mockChainId = 31337
vi.mock('next/navigation', () => ({
    useSearchParams: () => ({ get: (k) => (k === 'chn' ? mockChn : null) }),
}))
vi.mock('wagmi', () => ({ useChainId: () => mockChainId }))

const getChannelById = vi.fn()
vi.mock('@/launch/hooks/contracts/SalesChannel', () => ({
    default: () => ({ getChannelById }),
}))

// Real lib + jsdom localStorage (not mocked) so persistence behavior is exercised end-to-end.
import { ChannelAttributionProvider, useChannelAttribution } from '../channelAttribution'
import { writeChannelAttribution, readChannelAttribution } from '@/lib/channelAttribution'

const ZERO = '0x0000000000000000000000000000000000000000'
const CH_ADDR = '0x1111111111111111111111111111111111111111'

const wrapper = ({ children }) => <ChannelAttributionProvider>{children}</ChannelAttributionProvider>

beforeEach(() => {
    mockChn = null
    mockChainId = 31337
    getChannelById.mockReset()
    window.localStorage.clear()
})

describe('ChannelAttributionProvider', () => {
    it('resolves a valid URL chn to a validated BigInt channelId + channelData and persists it', async () => {
        mockChn = '1'
        getChannelById.mockResolvedValue([CH_ADDR, 'Acme'])
        const { result } = renderHook(() => useChannelAttribution(), { wrapper })
        await waitFor(() => expect(result.current.channelId).toBe(1n))
        expect(result.current.channelData).toEqual({ id: 1, addr: CH_ADDR, name: 'Acme' })
        expect(readChannelAttribution()).toBe(1) // last-touch persisted
    })

    it('falls back to stored attribution when the URL has no chn', async () => {
        writeChannelAttribution(2)
        getChannelById.mockResolvedValue([CH_ADDR, 'Beta'])
        const { result } = renderHook(() => useChannelAttribution(), { wrapper })
        await waitFor(() => expect(result.current.channelId).toBe(2n))
        expect(getChannelById).toHaveBeenCalledWith(2)
    })

    it('URL chn wins over stored (last-touch overwrite)', async () => {
        writeChannelAttribution(2)
        mockChn = '5'
        getChannelById.mockResolvedValue([CH_ADDR, 'Five'])
        const { result } = renderHook(() => useChannelAttribution(), { wrapper })
        await waitFor(() => expect(result.current.channelId).toBe(5n))
        expect(readChannelAttribution()).toBe(5)
    })

    it('gates an unknown channel (zero address) to 0n and clears storage', async () => {
        writeChannelAttribution(9)
        mockChn = '9'
        getChannelById.mockResolvedValue([ZERO, ''])
        const { result } = renderHook(() => useChannelAttribution(), { wrapper })
        await waitFor(() => expect(readChannelAttribution()).toBeNull()) // cleared
        expect(result.current.channelId).toBe(0n)
        expect(result.current.channelData).toBeNull()
    })

    it('on RPC failure attributes 0n this pass but KEEPS the stored referral', async () => {
        writeChannelAttribution(3)
        getChannelById.mockRejectedValue(new Error('rpc down'))
        const { result } = renderHook(() => useChannelAttribution(), { wrapper })
        await waitFor(() => expect(getChannelById).toHaveBeenCalledWith(3))
        expect(result.current.channelId).toBe(0n)
        expect(readChannelAttribution()).toBe(3) // kept for retry
    })

    it('ignores a non-positive-integer URL chn (no attribution, no write)', async () => {
        mockChn = '0'
        const { result } = renderHook(() => useChannelAttribution(), { wrapper })
        await waitFor(() => expect(result.current.channelId).toBe(0n))
        expect(getChannelById).not.toHaveBeenCalled()
        expect(readChannelAttribution()).toBeNull()
    })

    it('fails closed on chain switch, then re-validates against the new chain', async () => {
        mockChn = '1'
        getChannelById.mockResolvedValue([CH_ADDR, 'Acme'])
        const { result, rerender } = renderHook(() => useChannelAttribution(), { wrapper })
        await waitFor(() => expect(result.current.channelId).toBe(1n))

        // Switch chain; channel 1 does not exist on the new chain.
        mockChainId = 42161
        getChannelById.mockResolvedValue([ZERO, ''])
        rerender()

        // Re-validation gates to 0n (fail-closed) and clears the stale referral.
        await waitFor(() => expect(result.current.channelId).toBe(0n))
        expect(result.current.channelData).toBeNull()
        expect(readChannelAttribution()).toBeNull()
    })

    it('keeps the context value reference stable when nothing changes (no consumer loop)', async () => {
        mockChn = '1'
        getChannelById.mockResolvedValue([CH_ADDR, 'Acme'])
        const { result, rerender } = renderHook(() => useChannelAttribution(), { wrapper })
        await waitFor(() => expect(result.current.channelId).toBe(1n))
        const first = result.current
        rerender()
        expect(result.current).toBe(first)
    })
})
