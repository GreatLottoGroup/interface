

import { useAccount, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'

import useAddress from "@/launch/hooks/address"

import GreatNftABI from '@/abi/GreatLottoNFT.json'
import  useWrite  from '@/launch/hooks/write';

export default function useGreatLottoNft() {

    const config = useConfig();
    const { address: accountAddress } = useAccount()
    const { write, error, isLoading, isSuccess, isPending, isConfirm} = useWrite()
    const { GreatNftContractAddress } = useAddress();

    const getNftBalance = async (address) => {
        let data = await readContract(config, {
            address: GreatNftContractAddress,
            abi: GreatNftABI,
            functionName: 'balanceOf',
            args: [address || accountAddress]
        })
        return data;
    }

    const getNftToken = async (index, address) => {
        let data = await readContract(config, {
            address: GreatNftContractAddress,
            abi: GreatNftABI,
            functionName: 'tokenOfOwnerByIndex',
            args: [address || accountAddress, index]
        })
        return data;
    }

    const getNftTicket = async (token) => {
        let data = await readContract(config, {
            address: GreatNftContractAddress,
            abi: GreatNftABI,
            functionName: 'getTicket',
            args: [token]
        })
        return data;
    } 

    const getNftSVG = async (token) => {
        let uri = await readContract(config, {
            address: GreatNftContractAddress,
            abi: GreatNftABI,
            functionName: 'tokenURI',
            args: [token]
        })

        uri = uri.slice('data:application/json;base64,'.length);
        uri = Buffer.from(uri, 'base64');
        uri = JSON.parse(uri);
        let img = uri.image;
        img = img.slice('data:image/svg+xml;base64,'.length);
        img = Buffer.from(img, 'base64');
        return img;
    } 

    const getNFTSVGAddress = async () => {
        let data = await readContract(config, {
            address: GreatNftContractAddress,
            abi: GreatNftABI,
            functionName: 'NFTSVGAddress'
        })
        return data;        
    }

    const changeNFTSVGAddress = async (addr) => {
        let [tx, ] = await write({
            account: accountAddress,
            address: GreatNftContractAddress,
            abi: GreatNftABI,
            functionName: 'changeNFTSVGAddress',
            args: [addr],
        })
        return tx;
    }

    const getDrawState = async (token) =>
        readContract(config, {
            address: GreatNftContractAddress,
            abi: GreatNftABI,
            functionName: 'getDrawState',
            args: [token],
        })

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
            return await readContract(config, {
                address: GreatNftContractAddress,
                abi: GreatNftABI,
                functionName: 'getTicketsByOwner',
                args: [who, offset, limit],
            })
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