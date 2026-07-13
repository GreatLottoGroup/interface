'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useAccount, useChainId, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'
import { keccak256, toBytes } from 'viem'
import { useQueryClient } from '@tanstack/react-query'

import useWrite from '@/launch/hooks/write'
import useStableApi from '@/launch/hooks/useStableApi'
import { readKey, readKeyPrefix } from '@/launch/hooks/contracts/queryKeys'

/**
 * Generic PARTNER_CONTRACT_ROLE wiring for any AccessControlPartnerContract.
 *
 * The PARTNER_CONTRACT_ROLE is `keccak256("PARTNER_CONTRACT_ROLE")`. We prefer
 * reading the constant from the target contract's `PARTNER_CONTRACT_ROLE()`
 * getter (every AccessControlPartnerContract exposes it as a public constant);
 * if that read fails (older ABI / non-partner contract), we fall back to the
 * locally-computed keccak256 hash, which is identical on-chain.
 *
 * grantRole only accepts CONTRACT addresses (not EOAs) — the on-chain
 * AccessControlPartnerContract enforces this; the UI surfaces the caveat.
 *
 * Optional `watchAccount`: when provided, the hook keeps a REACTIVE reading of
 * `hasRole(role, watchAccount)` on `address` — used by the partner panel to show
 * whether a known authorization edge is wired (empty until granted, filled with
 * the partner address after). It reads once on mount / chain switch and is
 * refreshed after a successful grant/revoke. Omit it and behavior is unchanged.
 *
 * @param {`0x${string}`} address        target contract to grant/revoke the role ON
 * @param {Array}         abi            target contract ABI (must expose grantRole/revokeRole)
 * @param {{ watchAccount?: `0x${string}` }} [opts]  partner address to reactively watch
 */
const LOCAL_PARTNER_ROLE = keccak256(toBytes('PARTNER_CONTRACT_ROLE'))

export default function usePartnerRole(address, abi, { watchAccount } = {}) {
    const config = useConfig()
    const chainId = useChainId()
    const queryClient = useQueryClient()
    const { address: accountAddress } = useAccount()
    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite()

    // Cache-backed read (cache-contract-reads-react-query, design D1). Both reads here are
    // weak-time-sensitive (the role constant is immutable; hasRole changes only via grant/revoke
    // which invalidate below), so neither needs a fresh read.
    const cachedRead = (functionName, args = []) =>
        queryClient.fetchQuery({
            queryKey: readKey({ chainId, address, functionName, args }),
            queryFn: () => readContract(config, { address, abi, functionName, args }),
        })

    const invalidateContractReads = () =>
        queryClient.invalidateQueries({ queryKey: readKeyPrefix({ chainId, address }) })

    /** Resolve PARTNER_CONTRACT_ROLE — prefer from-chain getter, fall back to local hash. */
    const resolveRole = async () => {
        try {
            const role = await cachedRead('PARTNER_CONTRACT_ROLE')
            if (role) return role
        } catch { /* getter absent — fall back */ }
        return LOCAL_PARTNER_ROLE
    }

    /** hasRole(role, account) — check whether `account` already holds the partner role. */
    const hasRole = async (account) => {
        const role = await resolveRole()
        return cachedRead('hasRole', [role, account])
    }

    // ----- reactive hasRole watch (only when a partner address + target are given) -----
    const [authorized, setAuthorized] = useState(false)
    const [checkingAuthorization, setChecking] = useState(false)
    const aliveRef = useRef(true)

    const watching = !!address && !!abi && !!watchAccount

    // Self-contained (no cachedRead/resolveRole in deps — those rebuild every render): the
    // role resolve + hasRole read are inlined so the callback deps stay primitive/stable.
    const refreshAuthorization = useCallback(async () => {
        if (!watching) return
        setChecking(true)
        try {
            let role = LOCAL_PARTNER_ROLE
            try {
                const r = await queryClient.fetchQuery({
                    queryKey: readKey({ chainId, address, functionName: 'PARTNER_CONTRACT_ROLE' }),
                    queryFn: () => readContract(config, { address, abi, functionName: 'PARTNER_CONTRACT_ROLE' }),
                })
                if (r) role = r
            } catch { /* getter absent — use local hash */ }
            const ok = await queryClient.fetchQuery({
                queryKey: readKey({ chainId, address, functionName: 'hasRole', args: [role, watchAccount] }),
                queryFn: () => readContract(config, { address, abi, functionName: 'hasRole', args: [role, watchAccount] }),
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
        const role = await resolveRole()
        const [tx] = await write({
            account: accountAddress,
            address,
            abi,
            functionName: 'grantRole',
            args: [role, account],
        })
        if (tx) { await invalidateContractReads(); await refreshAuthorization() }
        return tx
    }

    const revokeRole = async (account) => {
        const role = await resolveRole()
        const [tx] = await write({
            account: accountAddress,
            address,
            abi,
            functionName: 'revokeRole',
            args: [role, account],
        })
        if (tx) { await invalidateContractReads(); await refreshAuthorization() }
        return tx
    }

    return useStableApi({
        PARTNER_CONTRACT_ROLE: LOCAL_PARTNER_ROLE,
        resolveRole,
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
