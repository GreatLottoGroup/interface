import { useAccount, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'
import { keccak256, toBytes } from 'viem'

import useWrite from '@/launch/hooks/write'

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
    const { address: accountAddress } = useAccount()
    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite()

    /** Resolve PARTNER_CONTRACT_ROLE — prefer from-chain getter, fall back to local hash. */
    const resolveRole = async () => {
        try {
            const role = await readContract(config, { address, abi, functionName: 'PARTNER_CONTRACT_ROLE' })
            if (role) return role
        } catch { /* getter absent — fall back */ }
        return LOCAL_PARTNER_ROLE
    }

    /** hasRole(role, account) — check whether `account` already holds the partner role. */
    const hasRole = async (account) => {
        const role = await resolveRole()
        return readContract(config, { address, abi, functionName: 'hasRole', args: [role, account] })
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
        return tx
    }

    return {
        PARTNER_CONTRACT_ROLE: LOCAL_PARTNER_ROLE,
        resolveRole,
        hasRole,
        grantRole,
        revokeRole,
        error, isLoading, isSuccess, isPending, isConfirm,
    }
}
