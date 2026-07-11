import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'

const writeSpy = vi.fn(async () => ['0xtx', 'success'])
vi.mock('@/launch/hooks/write', () => ({
    default: () => ({ write: writeSpy, error: null, isLoading: false, isSuccess: false, isPending: false, isConfirm: false }),
}))
vi.mock('@/launch/hooks/address', () => ({
    default: () => ({ InvestmentPositionContractAddress: '0xPOS' }),
}))
const readContract = vi.fn(async () => 0n)
vi.mock('wagmi/actions', () => ({ readContract: (_c, req) => readContract(req) }))
vi.mock('wagmi', () => ({ useConfig: () => ({}), useChainId: () => 31337, useAccount: () => ({ address: '0xacct' }) }))
const fetchQuerySpy = vi.fn((opts) => opts.queryFn())
const invalidateSpy = vi.fn(async () => {})
vi.mock('@tanstack/react-query', () => ({
    useQueryClient: () => ({ fetchQuery: fetchQuerySpy, invalidateQueries: invalidateSpy }),
}))

import useInvestmentPosition from '../InvestmentPosition'

beforeEach(() => { writeSpy.mockClear(); readContract.mockReset(); readContract.mockResolvedValue(0n) })

describe('useInvestmentPosition', () => {
    it('getPositionsByOwner spreads the paired [ids, positions] tuple', async () => {
        readContract.mockResolvedValueOnce([[1n, 2n], [{ a: 1 }, { a: 2 }]])
        const { result } = renderHook(() => useInvestmentPosition())
        const out = await result.current.getPositionsByOwner()
        expect(out).toEqual({ ids: [1n, 2n], positions: [{ a: 1 }, { a: 2 }] })
        expect(readContract.mock.calls[0][0].args).toEqual(['0xacct', 0n, 20n])
    })

    it('getPosition / getPositions / getSVGAddress hit the right functions', async () => {
        const { result } = renderHook(() => useInvestmentPosition())
        await result.current.getPosition(7n)
        expect(readContract.mock.calls[0][0].functionName).toBe('getPosition')
        readContract.mockClear()
        await result.current.getPositions([1n, 2n])
        expect(readContract.mock.calls[0][0].args).toEqual([[1n, 2n]])
        readContract.mockClear()
        await result.current.getSVGAddress()
        expect(readContract.mock.calls[0][0].functionName).toBe('SVGAddress')
    })

    it('listPositionsPaged reads a global page via getPositionsGlobal + totalSupply, then fans out ownerOf', async () => {
        // getPositionsGlobal returns the paired [ids, positions] tuple in one call.
        readContract.mockImplementation(async (req) => {
            switch (req.functionName) {
                case 'totalSupply': return 3n
                case 'getPositionsGlobal':
                    return [[10n, 11n, 12n], [{ principal: 1n }, { principal: 2n }, { principal: 3n }]]
                case 'ownerOf': return '0xowner' + req.args[0]
                default: return 0n
            }
        })
        const { result } = renderHook(() => useInvestmentPosition())
        const out = await result.current.listPositionsPaged(0n, 20n)
        expect(out.total).toBe(3n)
        expect(out.ids).toEqual([10n, 11n, 12n])
        expect(out.positions).toEqual([{ principal: 1n }, { principal: 2n }, { principal: 3n }])
        expect(out.owners).toEqual(['0xowner10', '0xowner11', '0xowner12'])
        // the page was fetched with the raw (offset, limit) — no client-side enumeration
        const gp = readContract.mock.calls.find((c) => c[0].functionName === 'getPositionsGlobal')
        expect(gp[0].args).toEqual([0n, 20n])
        // no per-index tokenByIndex / getPositions fan-out anymore
        expect(readContract.mock.calls.some((c) => c[0].functionName === 'tokenByIndex')).toBe(false)
    })

    it('listPositionsPaged returns an empty page when getPositionsGlobal is empty (no owner fan-out)', async () => {
        readContract.mockImplementation(async (req) => {
            switch (req.functionName) {
                case 'totalSupply': return 5n
                case 'getPositionsGlobal': return [[], []]
                default: return 0n
            }
        })
        const { result } = renderHook(() => useInvestmentPosition())
        const out = await result.current.listPositionsPaged(20n, 20n)
        expect(out).toEqual({ total: 5n, ids: [], positions: [], owners: [] })
        // no ownerOf fan-out for an empty page
        expect(readContract.mock.calls.some((c) => c[0].functionName === 'ownerOf')).toBe(false)
    })

    it('getPositionSVG decodes the on-chain tokenURI to SVG bytes', async () => {
        const svg = '<svg>pos</svg>'
        const img = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')
        const uri = 'data:application/json;base64,' + Buffer.from(JSON.stringify({ image: img })).toString('base64')
        readContract.mockResolvedValueOnce(uri)
        const { result } = renderHook(() => useInvestmentPosition())
        const out = await result.current.getPositionSVG(1n)
        expect(out.toString()).toBe(svg)
    })

    it('changeSVGAddress writes changeSVGAddress(addr)', async () => {
        const { result } = renderHook(() => useInvestmentPosition())
        const tx = await result.current.changeSVGAddress('0xsvg')
        expect(tx).toBe('0xtx')
        expect(writeSpy.mock.calls[0][0].functionName).toBe('changeSVGAddress')
        expect(writeSpy.mock.calls[0][0].args).toEqual(['0xsvg'])
    })
})
