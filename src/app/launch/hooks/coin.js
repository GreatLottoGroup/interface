
import { useAccount, useChainId, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'
import { erc20Abi } from 'viem'
import { useQueryClient } from '@tanstack/react-query'

import useWrite from './write'
import { readKey } from '@/launch/hooks/contracts/queryKeys'

export default function useCoin(coinAddr) {

    const { address: accountAddress } = useAccount()
    const config = useConfig();
    const chainId = useChainId();
    const queryClient = useQueryClient();

    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite()

    // Cache-backed ERC-20 read (cache-contract-reads-react-query, design D1). `fresh:true`
    // forces staleTime:0 (design D6) — REQUIRED for allowance/balance reads that feed an
    // authorization or spend decision (e.g. the re-read right after an approve tx), where a
    // 60s-stale value would mis-gate: stale-low allowance → false "insufficient", stale-high
    // → skip a needed approve → spend reverts. Display reads omit `fresh` and ride the 60s cache.
    const cachedRead = (address, functionName, args = [], { fresh = false } = {}) =>
        queryClient.fetchQuery({
            queryKey: readKey({ chainId, address, functionName, args }),
            queryFn: () => readContract(config, { address, abi: erc20Abi, functionName, args }),
            ...(fresh ? { staleTime: 0 } : {}),
        })

    const increaseAllowance = async (to, amount, addr, abi) => {
        let [tx, ] = await write({
            account: accountAddress,
            address: addr || coinAddr,
            abi: abi ||erc20Abi,
            functionName: 'approve',
            args: [to, amount]
        })
        return tx;
    }


    const getAllowance = async (to, addr, opts = {}) =>
        cachedRead(addr || coinAddr, 'allowance', [accountAddress, to], opts)

    const getBalance = async (owner, addr, opts = {}) =>
        cachedRead(addr || coinAddr, 'balanceOf', [owner || accountAddress], opts)

    const totalSupply = async (addr) => cachedRead(addr || coinAddr, 'totalSupply')

    return {
        getAllowance,
        increaseAllowance,
        getBalance,
        totalSupply,

        error,
        isLoading,
        isSuccess,
        isPending, 
        isConfirm
    }

}