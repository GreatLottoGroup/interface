import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import { zeroHash } from 'viem'

const writeSpy = vi.fn(async () => ['0xtx', 'success'])
vi.mock('@/launch/hooks/write', () => ({
    default: () => ({ write: writeSpy, error: null, isLoading: false, isSuccess: false, isPending: false, isConfirm: false }),
}))
const readContract = vi.fn()
vi.mock('wagmi/actions', () => ({ readContract: (_c, req) => readContract(req) }))
// Stable singletons: wagmi's useConfig / react-query's useQueryClient return the SAME
// reference every render in production. Returning a fresh object here would churn the
// reactive-watch callback deps and re-fire its effect in a loop (checking stuck true).
const CONFIG = {}
vi.mock('wagmi', () => ({ useConfig: () => CONFIG, useChainId: () => 31337, useAccount: () => ({ address: '0xadmin' }) }))
const fetchQuerySpy = vi.fn((opts) => opts.queryFn())
const invalidateSpy = vi.fn(async () => {})
const QUERY_CLIENT = { fetchQuery: fetchQuerySpy, invalidateQueries: invalidateSpy }
vi.mock('@tanstack/react-query', () => ({
    useQueryClient: () => QUERY_CLIENT,
}))

import useAdminRole from '../useAdminRole'

const TARGET = '0xtarget0000000000000000000000000000target'
const ABI = [{ name: 'grantRole' }]

beforeEach(() => { writeSpy.mockClear(); readContract.mockReset() })

describe('useAdminRole — role constant', () => {
    it('exposes DEFAULT_ADMIN_ROLE === zeroHash (bytes32(0))', () => {
        const { result } = renderHook(() => useAdminRole(TARGET, ABI))
        expect(result.current.DEFAULT_ADMIN_ROLE).toBe(zeroHash)
    })
})

describe('useAdminRole — role ops', () => {
    it('hasRole reads hasRole(DEFAULT_ADMIN_ROLE, account)', async () => {
        readContract.mockResolvedValueOnce(true)
        const { result } = renderHook(() => useAdminRole(TARGET, ABI))
        const out = await result.current.hasRole('0xcandidate')
        expect(out).toBe(true)
        const req = readContract.mock.calls[0][0]
        expect(req.functionName).toBe('hasRole')
        expect(req.args).toEqual([zeroHash, '0xcandidate'])
    })

    it('grantRole / revokeRole submit with the constant admin role', async () => {
        const { result } = renderHook(() => useAdminRole(TARGET, ABI))
        await result.current.grantRole('0xc')
        expect(writeSpy.mock.calls[0][0].functionName).toBe('grantRole')
        expect(writeSpy.mock.calls[0][0].args).toEqual([zeroHash, '0xc'])

        await result.current.revokeRole('0xc')
        expect(writeSpy.mock.calls[1][0].functionName).toBe('revokeRole')
        expect(writeSpy.mock.calls[1][0].args).toEqual([zeroHash, '0xc'])
    })

    it('does NOT read the chain to resolve the role on grant (uses the constant)', async () => {
        const { result } = renderHook(() => useAdminRole(TARGET, ABI))
        await result.current.grantRole('0xc')
        // no watchAccount → no reactive read; and the role is a constant → no resolve read
        expect(readContract).not.toHaveBeenCalled()
    })

    it('does NOT reactively read without watchAccount (backward compat)', async () => {
        const { result } = renderHook(() => useAdminRole(TARGET, ABI))
        expect(readContract).not.toHaveBeenCalled()
        expect(result.current.authorized).toBe(false)
        expect(result.current.authorizedAccount).toBe(null)
    })
})

describe('useAdminRole — reactive authorization watch', () => {
    const ADMIN = '0xadmin000000000000000000000000000000admin'

    it('reads hasRole(DEFAULT_ADMIN_ROLE, watchAccount) on mount and reflects a held role', async () => {
        readContract.mockImplementation((req) =>
            Promise.resolve(req.functionName === 'hasRole' ? true : undefined))
        const { result } = renderHook(() => useAdminRole(TARGET, ABI, { watchAccount: ADMIN }))
        await waitFor(() => expect(result.current.authorized).toBe(true))
        expect(result.current.authorizedAccount).toBe(ADMIN)
        const req = readContract.mock.calls.find((c) => c[0].functionName === 'hasRole')[0]
        expect(req.args).toEqual([zeroHash, ADMIN])
    })

    it('stays unauthorized when the watched account does not hold the role', async () => {
        readContract.mockImplementation((req) =>
            Promise.resolve(req.functionName === 'hasRole' ? false : undefined))
        const { result } = renderHook(() => useAdminRole(TARGET, ABI, { watchAccount: ADMIN }))
        await waitFor(() => expect(result.current.checkingAuthorization).toBe(false))
        expect(result.current.authorized).toBe(false)
        expect(result.current.authorizedAccount).toBe(null)
    })

    it('flips the watch to authorized after a successful grantRole', async () => {
        let granted = false
        readContract.mockImplementation((req) =>
            Promise.resolve(req.functionName === 'hasRole' ? granted : undefined))
        const { result } = renderHook(() => useAdminRole(TARGET, ABI, { watchAccount: ADMIN }))
        await waitFor(() => expect(result.current.checkingAuthorization).toBe(false))
        expect(result.current.authorized).toBe(false)

        granted = true // the grant lands on-chain
        await act(async () => { await result.current.grantRole(ADMIN) })
        await waitFor(() => expect(result.current.authorized).toBe(true))
    })
})
