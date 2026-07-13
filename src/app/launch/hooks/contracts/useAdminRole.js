'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useAccount, useChainId, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'
import { zeroHash } from 'viem'
import { useQueryClient } from '@tanstack/react-query'

import useWrite from '@/launch/hooks/write'
import useStableApi from '@/launch/hooks/useStableApi'
import { readKey, readKeyPrefix } from '@/launch/hooks/contracts/queryKeys'

/**
 * Generic DEFAULT_ADMIN_ROLE (admin) grant/revoke/read for any OpenZeppelin
 * AccessControl contract. Sibling of usePartnerRole, but strictly simpler:
 * DEFAULT_ADMIN_ROLE is definitionally `bytes32(0)` on every AccessControl
 * contract, so we use the viem `zeroHash` constant directly — no on-chain role
 * getter round-trip and no falsy-role fallback branch.
 *
 * Admin transfer has NO atomic on-chain primitive here (no Ownable2Step / no
 * AccessControlDefaultAdminRules), so a transfer is a manual two-step flow:
 * grantRole(newAdmin) → verify → revokeRole(oldAdmin). The UI drives both.
 *
 * grantRole on the seven AccessControlPartnerContract-derived contracts rejects
 * NON-contract (EOA) grantees on-chain; revokeRole is unrestricted. The panel
 * surfaces that caveat per-contract.
 *
 * Optional `watchAccount`: when provided, the hook keeps a REACTIVE reading of
 * `hasRole(DEFAULT_ADMIN_ROLE, watchAccount)` on `address` — used by the admin
 * panel to show whether the known current admin still holds the role. It reads
 * once on mount / chain switch and is refreshed after a successful grant/revoke.
 * Omit it and behavior is unchanged.
 *
 * @param {`0x${string}`} address        target contract to grant/revoke admin ON
 * @param {Array}         abi            target contract ABI (must expose grantRole/revokeRole/hasRole)
 * @param {{ watchAccount?: `0x${string}` }} [opts]  admin address to reactively watch
 */
const DEFAULT_ADMIN_ROLE = zeroHash // 0x0000…0000 — OZ AccessControl admin role

export default function useAdminRole(address, abi, { watchAccount } = {}) {
    const config = useConfig()
    const chainId = useChainId()
    const queryClient = useQueryClient()
    const { address: accountAddress } = useAccount()
    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite()

    // Cache-backed read (cache-contract-reads-react-query, design D1). hasRole changes only via
    // grant/revoke which invalidate below, so it does not need a forced-fresh read.
    const cachedRead = (functionName, args = []) =>
        queryClient.fetchQuery({
            queryKey: readKey({ chainId, address, functionName, args }),
            queryFn: () => readContract(config, { address, abi, functionName, args }),
        })

    const invalidateContractReads = () =>
        queryClient.invalidateQueries({ queryKey: readKeyPrefix({ chainId, address }) })

    /** hasRole(DEFAULT_ADMIN_ROLE, account) — check whether `account` is an admin. */
    const hasRole = (account) => cachedRead('hasRole', [DEFAULT_ADMIN_ROLE, account])

    // ----- reactive hasRole watch (only when a watch address + target are given) -----
    const [authorized, setAuthorized] = useState(false)
    const [checkingAuthorization, setChecking] = useState(false)
    const aliveRef = useRef(true)

    const watching = !!address && !!abi && !!watchAccount

    // Self-contained (no cachedRead in deps — it rebuilds every render): the hasRole read is
    // inlined so the callback deps stay primitive/stable. Uses the constant role directly.
    const refreshAuthorization = useCallback(async () => {
        if (!watching) return
        setChecking(true)
        try {
            const ok = await queryClient.fetchQuery({
                queryKey: readKey({ chainId, address, functionName: 'hasRole', args: [DEFAULT_ADMIN_ROLE, watchAccount] }),
                queryFn: () => readContract(config, { address, abi, functionName: 'hasRole', args: [DEFAULT_ADMIN_ROLE, watchAccount] }),
            })
            if (aliveRef.current) setAuthorized(!!ok)
        } catch {
            if (aliveRef.current) setAuthorized(false)
        } finally {
            if (aliveRef.current) setChecking(false)
        }
    }, [watching, config, chainId, address, abi, watchAccount, queryClient])

    useEffect(() => {
        aliveRef.current = true
        if (watching) refreshAuthorization()
        // chainId is captured inside refreshAuthorization; a chain switch changes the callback
        return () => { aliveRef.current = false }
    }, [watching, refreshAuthorization])

    const grantRole = async (account) => {
        const [tx] = await write({
            account: accountAddress,
            address,
            abi,
            functionName: 'grantRole',
            args: [DEFAULT_ADMIN_ROLE, account],
        })
        if (tx) { await invalidateContractReads(); await refreshAuthorization() }
        return tx
    }

    const revokeRole = async (account) => {
        const [tx] = await write({
            account: accountAddress,
            address,
            abi,
            functionName: 'revokeRole',
            args: [DEFAULT_ADMIN_ROLE, account],
        })
        if (tx) { await invalidateContractReads(); await refreshAuthorization() }
        return tx
    }

    return useStableApi({
        DEFAULT_ADMIN_ROLE,
        hasRole,
        grantRole,
        revokeRole,
        refreshAuthorization,
        authorized,
        authorizedAccount: authorized && watchAccount ? watchAccount : null,
        checkingAuthorization,
        error, isLoading, isSuccess, isPending, isConfirm,
    })
}
