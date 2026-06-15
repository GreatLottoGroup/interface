
import { useAccount, useConfig } from 'wagmi'
import { readContract, getChainId } from 'wagmi/actions'

import useWrite from './write';

import PermitABI from '@/abi/permit_abi.json'

export default function usePermit() {

    const config = useConfig();
    const { address: accountAddress } = useAccount()

    const { sign, error, isLoading, isSuccess} = useWrite()


    const getSignMessage = async (token, spender, amount, deadline) => {

        let chainId = getChainId(config);

        let name =  await readContract(config, {
            address: token,
            abi: PermitABI,
            functionName: 'name'
        });

        let version = await readContract(config, {
                address: token,
                abi: PermitABI,
                functionName: 'version'
            });
        version = version || '1';

        let nonce = await readContract(config, {
            address: token,
            abi: PermitABI,
            functionName: 'nonces', 
            args: [accountAddress]
        });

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