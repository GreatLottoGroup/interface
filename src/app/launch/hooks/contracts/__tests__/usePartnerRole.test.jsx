import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import { keccak256, toBytes } from 'viem'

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

import usePartnerRole from '../usePartnerRole'

const TARGET = '0xtarget0000000000000000000000000000target'
const ABI = [{ name: 'grantRole' }]
const LOCAL_ROLE = keccak256(toBytes('PARTNER_CONTRACT_ROLE'))

beforeEach(() => { writeSpy.mockClear(); readContract.mockReset() })

describe('usePartnerRole.resolveRole', () => {
    it('prefers the on-chain PARTNER_CONTRACT_ROLE() getter', async () => {
        readContract.mockResolvedValueOnce('0xONCHAINROLE')
        const { result } = renderHook(() => usePartnerRole(TARGET, ABI))
        expect(await result.current.resolveRole()).toBe('0xONCHAINROLE')
    })

    it('falls back to the local keccak hash when the getter throws', async () => {
        readContract.mockRejectedValueOnce(new Error('no getter'))
        const { result } = renderHook(() => usePartnerRole(TARGET, ABI))
        expect(await result.current.resolveRole()).toBe(LOCAL_ROLE)
    })

    it('falls back to local hash when the getter returns a falsy role', async () => {
        readContract.mockResolvedValueOnce(undefined)
        const { result } = renderHook(() => usePartnerRole(TARGET, ABI))
        expect(await result.current.resolveRole()).toBe(LOCAL_ROLE)
    })

    it('exposes the local PARTNER_CONTRACT_ROLE constant', () => {
        const { result } = renderHook(() => usePartnerRole(TARGET, ABI))
        expect(result.current.PARTNER_CONTRACT_ROLE).toBe(LOCAL_ROLE)
    })
})

describe('usePartnerRole — role ops', () => {
    it('hasRole reads hasRole(role, account)', async () => {
        readContract.mockResolvedValueOnce('0xR').mockResolvedValueOnce(true) // resolveRole then hasRole
        const { result } = renderHook(() => usePartnerRole(TARGET, ABI))
        const out = await result.current.hasRole('0xcontract')
        expect(out).toBe(true)
        const hasRoleReq = readContract.mock.calls[1][0]
        expect(hasRoleReq.functionName).toBe('hasRole')
        expect(hasRoleReq.args).toEqual(['0xR', '0xcontract'])
    })

    it('grantRole / revokeRole submit with the resolved role', async () => {
        readContract.mockResolvedValue('0xR')
        const { result } = renderHook(() => usePartnerRole(TARGET, ABI))
        await result.current.grantRole('0xc')
        expect(writeSpy.mock.calls[0][0].functionName).toBe('grantRole')
        expect(writeSpy.mock.calls[0][0].args).toEqual(['0xR', '0xc'])

        await result.current.revokeRole('0xc')
        expect(writeSpy.mock.calls[1][0].functionName).toBe('revokeRole')
    })

    it('does NOT reactively read without watchAccount (backward compat)', async () => {
        readContract.mockResolvedValue('0xR')
        const { result } = renderHook(() => usePartnerRole(TARGET, ABI))
        // the reactive watch is inert: no read fires on mount, defaults are off
        expect(readContract).not.toHaveBeenCalled()
        expect(result.current.authorized).toBe(false)
        expect(result.current.authorizedAccount).toBe(null)
    })
})

describe('usePartnerRole — reactive authorization watch', () => {
    const PARTNER = '0xpartner00000000000000000000000000partner'

    it('reads hasRole(role, watchAccount) on mount and reflects an authorized partner', async () => {
        readContract.mockImplementation((req) =>
            Promise.resolve(req.functionName === 'PARTNER_CONTRACT_ROLE' ? '0xR'
                : req.functionName === 'hasRole' ? true : undefined))
        const { result } = renderHook(() => usePartnerRole(TARGET, ABI, { watchAccount: PARTNER }))
        await waitFor(() => expect(result.current.authorized).toBe(true))
        expect(result.current.authorizedAccount).toBe(PARTNER)
        const hasRoleReq = readContract.mock.calls.find((c) => c[0].functionName === 'hasRole')[0]
        expect(hasRoleReq.args).toEqual(['0xR', PARTNER])
    })

    it('stays unauthorized (empty) when the partner does not hold the role', async () => {
        readContract.mockImplementation((req) =>
            Promise.resolve(req.functionName === 'PARTNER_CONTRACT_ROLE' ? '0xR'
                : req.functionName === 'hasRole' ? false : undefined))
        const { result } = renderHook(() => usePartnerRole(TARGET, ABI, { watchAccount: PARTNER }))
        await waitFor(() => expect(result.current.checkingAuthorization).toBe(false))
        expect(result.current.authorized).toBe(false)
        expect(result.current.authorizedAccount).toBe(null)
    })

    it('flips the watch to authorized after a successful grantRole', async () => {
        let granted = false
        readContract.mockImplementation((req) =>
            Promise.resolve(req.functionName === 'PARTNER_CONTRACT_ROLE' ? '0xR'
                : req.functionName === 'hasRole' ? granted : undefined))
        const { result } = renderHook(() => usePartnerRole(TARGET, ABI, { watchAccount: PARTNER }))
        await waitFor(() => expect(result.current.checkingAuthorization).toBe(false))
        expect(result.current.authorized).toBe(false)

        granted = true // the grant lands on-chain
        await act(async () => { await result.current.grantRole(PARTNER) })
        await waitFor(() => expect(result.current.authorized).toBe(true))
    })
})
