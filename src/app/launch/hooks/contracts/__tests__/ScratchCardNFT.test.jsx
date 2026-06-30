import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'

const writeSpy = vi.fn(async () => ['0xtx', 'success'])
vi.mock('@/launch/hooks/write', () => ({
    default: () => ({ write: writeSpy, error: null, isLoading: false, isSuccess: false, isPending: false, isConfirm: false }),
}))
vi.mock('@/launch/hooks/address', () => ({
    default: () => ({ ScratchCardNFTContractAddress: '0xNFT' }),
}))
vi.mock('@/launch/hooks/deadline', () => ({
    default: () => ({ getDeadline: async () => 7777n }),
}))
const readContract = vi.fn(async () => 0n)
vi.mock('wagmi/actions', () => ({ readContract: (_c, req) => readContract(req) }))
vi.mock('wagmi', () => ({
    useConfig: () => ({}),
    useChainId: () => 31337,
    useAccount: () => ({ address: '0xacct' }),
}))
// React Query stub (cache-contract-reads-react-query): fetchQuery passes through to the
// queryFn (no real cache) so the existing "readContract called with X" checks still hold.
const fetchQuerySpy = vi.fn((opts) => opts.queryFn())
const invalidateSpy = vi.fn(async () => {})
vi.mock('@tanstack/react-query', () => ({
    useQueryClient: () => ({ fetchQuery: fetchQuerySpy, invalidateQueries: invalidateSpy }),
}))

import useScratchCardNFT from '../ScratchCardNFT'

beforeEach(() => {
    writeSpy.mockClear(); readContract.mockReset(); readContract.mockResolvedValue(0n)
    fetchQuerySpy.mockClear(); invalidateSpy.mockClear()
})

describe('useScratchCardNFT — reads', () => {
    it.each([
        ['getCard', (h) => h.getCard(1n), 'getCard'],
        ['isCardId', (h) => h.isCardId(1n), 'isCardId'],
        ['isTicketId', (h) => h.isTicketId(1n), 'isTicketId'],
        ['balanceOf', (h) => h.balanceOf('0xo', 1n), 'balanceOf'],
        ['totalSupply', (h) => h.totalSupply(1n), 'totalSupply'],
        ['totalSupplyOfCards', (h) => h.totalSupplyOfCards(), 'totalSupplyOfCards'],
        ['tokenByIndexOfCards', (h) => h.tokenByIndexOfCards(0n), 'tokenByIndexOfCards'],
    ])('%s targets the NFT address', async (_n, call, fn) => {
        const { result } = renderHook(() => useScratchCardNFT())
        await call(result.current)
        const req = readContract.mock.calls[0][0]
        expect(req.functionName).toBe(fn)
        expect(req.address).toBe('0xNFT')
    })

    it('owner-enumeration reads default to the connected account when owner omitted', async () => {
        const { result } = renderHook(() => useScratchCardNFT())
        await result.current.balanceOfCards()
        expect(readContract.mock.calls[0][0].args).toEqual(['0xacct'])
        readContract.mockClear()
        await result.current.balanceOfTickets('0xother')
        expect(readContract.mock.calls[0][0].args).toEqual(['0xother'])
        readContract.mockClear()
        await result.current.tokenOfOwnerByIndexOfCards(undefined, 2n)
        expect(readContract.mock.calls[0][0].args).toEqual(['0xacct', 2n])
        readContract.mockClear()
        await result.current.tokenOfOwnerByIndexOfTickets(undefined, 3n)
        expect(readContract.mock.calls[0][0].args).toEqual(['0xacct', 3n])
    })

    it('creator-enumeration reads default to account when creator omitted', async () => {
        const { result } = renderHook(() => useScratchCardNFT())
        await result.current.balanceOfCardsByCreator()
        expect(readContract.mock.calls[0][0].functionName).toBe('balanceOfCardsByCreator')
        expect(readContract.mock.calls[0][0].args).toEqual(['0xacct'])
        readContract.mockClear()
        await result.current.tokenOfCreatorByIndex('0xc', 1n)
        expect(readContract.mock.calls[0][0].args).toEqual(['0xc', 1n])
    })

    it('getTicket flattens [ticket, card] into { ...ticket, card }', async () => {
        readContract.mockResolvedValueOnce([{ tokenId: 9n, bonus: 100n }, { name: 'Card#1' }])
        const { result } = renderHook(() => useScratchCardNFT())
        const out = await result.current.getTicket(9n)
        expect(out).toEqual({ tokenId: 9n, bonus: 100n, card: { name: 'Card#1' } })
    })
})

describe('useScratchCardNFT — listCreatorCardIds', () => {
    it('returns [] when the creator owns no cards', async () => {
        readContract.mockResolvedValueOnce(0n) // balanceOfCardsByCreator
        const { result } = renderHook(() => useScratchCardNFT())
        expect(await result.current.listCreatorCardIds('0xc')).toEqual([])
    })

    it('fans out tokenOfCreatorByIndex for each index', async () => {
        readContract
            .mockResolvedValueOnce(3n)   // length
            .mockResolvedValueOnce(10n)  // index 0
            .mockResolvedValueOnce(11n)  // index 1
            .mockResolvedValueOnce(12n)  // index 2
        const { result } = renderHook(() => useScratchCardNFT())
        const ids = await result.current.listCreatorCardIds('0xc')
        expect(ids).toEqual([10n, 11n, 12n])
    })
})

describe('useScratchCardNFT — getNftSVG base64 decode', () => {
    it('decodes data:application/json;base64 → inner SVG buffer', async () => {
        const svg = '<svg>hi</svg>'
        const imgData = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')
        const json = JSON.stringify({ image: imgData })
        const uri = 'data:application/json;base64,' + Buffer.from(json).toString('base64')
        readContract.mockResolvedValueOnce(uri)
        const { result } = renderHook(() => useScratchCardNFT())
        const out = await result.current.getNftSVG(1n)
        expect(out.toString()).toBe(svg)
    })

    it('getNFTSVGAddress reads NFTSVGAddress', async () => {
        const { result } = renderHook(() => useScratchCardNFT())
        await result.current.getNFTSVGAddress()
        expect(readContract.mock.calls[0][0].functionName).toBe('NFTSVGAddress')
    })
})

describe('useScratchCardNFT — writes', () => {
    it('changeNFTSVGAddress returns just the tx hash', async () => {
        const { result } = renderHook(() => useScratchCardNFT())
        const tx = await result.current.changeNFTSVGAddress('0xsvg')
        expect(tx).toBe('0xtx')
        expect(writeSpy.mock.calls[0][0].functionName).toBe('changeNFTSVGAddress')
    })

    it('pauseCard / unpauseCard pass [tokenId, deadline]', async () => {
        const { result } = renderHook(() => useScratchCardNFT())
        await result.current.pauseCard(5n)
        expect(writeSpy.mock.calls[0][0].functionName).toBe('pauseCard')
        expect(writeSpy.mock.calls[0][0].args).toEqual([5n, 7777n])
        await result.current.unpauseCard(6n)
        expect(writeSpy.mock.calls[1][0].functionName).toBe('unpauseCard')
        expect(writeSpy.mock.calls[1][0].args).toEqual([6n, 7777n])
    })
})
