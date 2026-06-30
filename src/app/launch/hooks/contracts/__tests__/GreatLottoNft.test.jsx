import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'

const writeSpy = vi.fn(async () => ['0xtx', 'success'])
vi.mock('@/launch/hooks/write', () => ({
    default: () => ({ write: writeSpy, error: null, isLoading: false, isSuccess: false, isPending: false, isConfirm: false }),
}))
vi.mock('@/launch/hooks/address', () => ({
    default: () => ({ GreatNftContractAddress: '0xGNFT' }),
}))
const readContract = vi.fn(async () => 0n)
vi.mock('wagmi/actions', () => ({ readContract: (_c, req) => readContract(req) }))
vi.mock('wagmi', () => ({ useConfig: () => ({}), useChainId: () => 31337, useAccount: () => ({ address: '0xacct' }) }))
const fetchQuerySpy = vi.fn((opts) => opts.queryFn())
const invalidateSpy = vi.fn(async () => {})
vi.mock('@tanstack/react-query', () => ({
    useQueryClient: () => ({ fetchQuery: fetchQuerySpy, invalidateQueries: invalidateSpy }),
}))

import useGreatLottoNft from '../GreatLottoNft'

beforeEach(() => { writeSpy.mockClear(); readContract.mockReset(); readContract.mockResolvedValue(0n) })

describe('useGreatLottoNft — reads', () => {
    it('getNftBalance defaults to account; getNftToken passes [owner, index]', async () => {
        const { result } = renderHook(() => useGreatLottoNft())
        await result.current.getNftBalance()
        expect(readContract.mock.calls[0][0].args).toEqual(['0xacct'])
        readContract.mockClear()
        await result.current.getNftToken(2n, '0xo')
        expect(readContract.mock.calls[0][0].functionName).toBe('tokenOfOwnerByIndex')
        expect(readContract.mock.calls[0][0].args).toEqual(['0xo', 2n])
    })

    it.each([
        ['getNftTicket', (h) => h.getNftTicket(1n), 'getTicket'],
        ['getDrawState', (h) => h.getDrawState(1n), 'getDrawState'],
        ['getNFTSVGAddress', (h) => h.getNFTSVGAddress(), 'NFTSVGAddress'],
    ])('%s', async (_n, call, fn) => {
        const { result } = renderHook(() => useGreatLottoNft())
        await call(result.current)
        expect(readContract.mock.calls[0][0].functionName).toBe(fn)
    })

    it('getNftSVG decodes the on-chain tokenURI to SVG bytes', async () => {
        const svg = '<svg>g</svg>'
        const img = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')
        const uri = 'data:application/json;base64,' + Buffer.from(JSON.stringify({ image: img })).toString('base64')
        readContract.mockResolvedValueOnce(uri)
        const { result } = renderHook(() => useGreatLottoNft())
        expect((await result.current.getNftSVG(1n)).toString()).toBe(svg)
    })
})

describe('useGreatLottoNft — listTicketsByOwner', () => {
    it('uses the batch getTicketsByOwner view when available', async () => {
        readContract.mockResolvedValueOnce(['ticketA', 'ticketB'])
        const { result } = renderHook(() => useGreatLottoNft())
        const out = await result.current.listTicketsByOwner('0xo')
        expect(out).toEqual(['ticketA', 'ticketB'])
        expect(readContract.mock.calls[0][0].functionName).toBe('getTicketsByOwner')
    })

    it('falls back to per-token enumeration when the batch view reverts', async () => {
        readContract
            .mockRejectedValueOnce(new Error('no getTicketsByOwner')) // batch attempt
            .mockResolvedValueOnce(2n)        // getNftBalance
            .mockResolvedValueOnce(100n)      // tokenOfOwnerByIndex(0)
            .mockResolvedValueOnce('tkt100')  // getTicket(100)
            .mockResolvedValueOnce(101n)      // tokenOfOwnerByIndex(1)
            .mockResolvedValueOnce('tkt101')  // getTicket(101)
        const { result } = renderHook(() => useGreatLottoNft())
        const out = await result.current.listTicketsByOwner()
        expect(out).toEqual(['tkt100', 'tkt101'])
    })
})

describe('useGreatLottoNft — writes', () => {
    it('changeNFTSVGAddress writes + returns tx', async () => {
        const { result } = renderHook(() => useGreatLottoNft())
        const tx = await result.current.changeNFTSVGAddress('0xsvg')
        expect(tx).toBe('0xtx')
        expect(writeSpy.mock.calls[0][0].functionName).toBe('changeNFTSVGAddress')
    })
})
