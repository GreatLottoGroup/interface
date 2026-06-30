

import { useAccount, useChainId, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'
import { useQueryClient } from '@tanstack/react-query'

import useAddress from "@/launch/hooks/address"

import GreatNftABI from '@/abi/GreatLottoNFT.json'
import  useWrite  from '@/launch/hooks/write';
import { readKey, readKeyPrefix } from '@/launch/hooks/contracts/queryKeys'

export default function useGreatLottoNft() {

    const config = useConfig();
    const chainId = useChainId();
    const queryClient = useQueryClient();
    const { address: accountAddress } = useAccount()
    const { write, error, isLoading, isSuccess, isPending, isConfirm} = useWrite()
    const { GreatNftContractAddress } = useAddress();

    // Cache-backed read (cache-contract-reads-react-query, design D1).
    const cachedRead = (functionName, args = []) =>
        queryClient.fetchQuery({
            queryKey: readKey({ chainId, address: GreatNftContractAddress, functionName, args }),
            queryFn: () => readContract(config, { address: GreatNftContractAddress, abi: GreatNftABI, functionName, args }),
        })

    const invalidateContractReads = () =>
        queryClient.invalidateQueries({ queryKey: readKeyPrefix({ chainId, address: GreatNftContractAddress }) })

    const getNftBalance = async (address) => cachedRead('balanceOf', [address || accountAddress])

    const getNftToken = async (index, address) => cachedRead('tokenOfOwnerByIndex', [address || accountAddress, index])

    const getNftTicket = async (token) => cachedRead('getTicket', [token])

    const getNftSVG = async (token) => {
        let uri = await cachedRead('tokenURI', [token])
        uri = uri.slice('data:application/json;base64,'.length);
        uri = Buffer.from(uri, 'base64');
        uri = JSON.parse(uri);
        let img = uri.image;
        img = img.slice('data:image/svg+xml;base64,'.length);
        img = Buffer.from(img, 'base64');
        return img;
    }

    const getNFTSVGAddress = async () => cachedRead('NFTSVGAddress')

    const changeNFTSVGAddress = async (addr) => {
        let [tx, ] = await write({
            account: accountAddress,
            address: GreatNftContractAddress,
            abi: GreatNftABI,
            functionName: 'changeNFTSVGAddress',
            args: [addr],
        })
        if (tx) await invalidateContractReads()
        return tx;
    }

    const getDrawState = async (token) => cachedRead('getDrawState', [token])

    /**
     * List the owner's tickets, preferring the C3 batch view
     * `getTicketsByOwner(owner, offset, limit)` (limit ≤ 32). When the deployed
     * ABI doesn't yet expose it (GreatLottoCore C3 not synced), fall back to
     * per-token enumeration. The fallback is removed once the ABI is re-synced
     * (no permanent double path — coordination doc tracks the sync).
     */
    const listTicketsByOwner = async (owner, offset = 0n, limit = 32n) => {
        const who = owner || accountAddress
        try {
            return await cachedRead('getTicketsByOwner', [who, offset, limit])
        } catch {
            // Fallback: balanceOf + tokenOfOwnerByIndex + getTicket
            const bal = Number(await getNftBalance(who))
            const start = Number(offset)
            const end = Math.min(bal, start + Number(limit))
            const out = []
            for (let i = start; i < end; i++) {
                const id = await getNftToken(BigInt(i), who)
                out.push(await getNftTicket(id))
            }
            return out
        }
    }

    return {
        getNftBalance,
        getNftToken,
        getNftTicket,
        getDrawState,
        listTicketsByOwner,
        getNftSVG,
        getNFTSVGAddress,
        changeNFTSVGAddress,

        error,
        isLoading,
        isSuccess,
        isPending,
        isConfirm,
    }


}