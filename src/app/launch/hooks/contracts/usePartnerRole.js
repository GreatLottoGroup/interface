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
 * @param {`0x${string}`} address  target contract to grant/revoke the role ON
 * @param {Array}         abi      target contract ABI (must expose grantRole/revokeRole)
 */
const LOCAL_PARTNER_ROLE = keccak256(toBytes('PARTNER_CONTRACT_ROLE'))

export default function usePartnerRole(address, abi) {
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

    const grantRole = async (account) => {
        const role = await resolveRole()
        const [tx] = await write({
            account: accountAddress,
            address,
            abi,
            functionName: 'grantRole',
            args: [role, account],
        })
        if (tx) await invalidateContractReads()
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
        if (tx) await invalidateContractReads()
        return tx
    }

    return useStableApi({
        PARTNER_CONTRACT_ROLE: LOCAL_PARTNER_ROLE,
        resolveRole,
        hasRole,
        grantRole,
        revokeRole,
        error, isLoading, isSuccess, isPending, isConfirm,
    })
}
