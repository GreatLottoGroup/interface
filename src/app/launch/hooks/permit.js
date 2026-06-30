
import { useAccount, useConfig } from 'wagmi'
import { readContract, getChainId } from 'wagmi/actions'
import { useQueryClient } from '@tanstack/react-query'

import useWrite from './write';
import { readKey } from '@/launch/hooks/contracts/queryKeys'

import PermitABI from '@/abi/permit_abi.json'

export default function usePermit() {

    const config = useConfig();
    const queryClient = useQueryClient();
    const { address: accountAddress } = useAccount()

    const { sign, error, isLoading, isSuccess} = useWrite()

    // Cache-backed permit read (cache-contract-reads-react-query). `fresh:true` forces a
    // staleTime:0 read — required for `nonces` (design D6): EIP-2612 nonce auto-increments on
    // every successful permit, so a 60s-stale nonce would sign a message invalid for the
    // current chain nonce → permit reverts. `name`/`version` are immutable → may hit cache.
    const cachedRead = (chainId, token, functionName, args = [], { fresh = false } = {}) =>
        queryClient.fetchQuery({
            queryKey: readKey({ chainId, address: token, functionName, args }),
            queryFn: () => readContract(config, { address: token, abi: PermitABI, functionName, args }),
            ...(fresh ? { staleTime: 0 } : {}),
        })

    const getSignMessage = async (token, spender, amount, deadline) => {

        let chainId = getChainId(config);

        let name = await cachedRead(chainId, token, 'name')

        let version = await cachedRead(chainId, token, 'version')
        version = version || '1';

        let nonce = await cachedRead(chainId, token, 'nonces', [accountAddress], { fresh: true })

        // 标准 EIP-2612 permit（GLC / USDC 均走此路径；DAI 非标准 permit 已下线）。
        const signReq = {
            types: {Permit: [
                {name: "owner", type: "address"},
                {name: "spender", type: "address"},
                {name: "value", type: "uint256"},
                {name: "nonce", type: "uint256"},
                {name: "deadline", type: "uint256"}
            ]},
            message: {owner: accountAddress, spender, value: amount, nonce, deadline}
        }

        console.log({name, version, chainId, verifyingContract: token })
        console.log(signReq)

        let signMsg = await sign({
            account: accountAddress,
            domain: {name, version, chainId, verifyingContract: token },
            primaryType: 'Permit',
            ...signReq
        });
        return signMsg;

    }


    return {

        getSignMessage,

        error,
        isLoading,
        isSuccess,
        
    }


}