import { useAccount, useChainId, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'
import { useQueryClient } from '@tanstack/react-query'

import useAddress from '@/launch/hooks/address'
import useWrite from '@/launch/hooks/write'
import useStableApi from '@/launch/hooks/useStableApi'
import InvestmentPositionABI from '@/abi/InvestmentPosition.json'
import { readKey, readKeyPrefix } from '@/launch/hooks/contracts/queryKeys'

/**
 * Reads for the InvestmentPosition ERC721 (position-NFT investment model).
 * Each investment on the GreatLotto PrizePool mints one of these NFTs with an
 * on-chain SVG. Owner enumeration uses the single paged view
 * getPositionsByOwner (returns ids + positions paired, limit ≤ 20).
 */
export default function useInvestmentPosition() {
    const config = useConfig()
    const chainId = useChainId()
    const queryClient = useQueryClient()
    const { address: accountAddress } = useAccount()
    const { InvestmentPositionContractAddress } = useAddress()
    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite()

    // 统一只读 helper — 经 React Query 缓存（cache-contract-reads-react-query, design D1）
    const read = (functionName, args = []) => queryClient.fetchQuery({
        queryKey: readKey({ chainId, address: InvestmentPositionContractAddress, functionName, args }),
        queryFn: () => readContract(config, {
            address: InvestmentPositionContractAddress, abi: InvestmentPositionABI, functionName, args,
        }),
    })

    const invalidateContractReads = () =>
        queryClient.invalidateQueries({ queryKey: readKeyPrefix({ chainId, address: InvestmentPositionContractAddress }) })

    // Returns { ids: bigint[], positions: Position[] } — the contract pairs
    // ids[i] ↔ positions[i] in a single read (no second call to align by order).
    const getPositionsByOwner = async (owner, offset = 0n, limit = 20n) => {
        const [ids, positions] = await read('getPositionsByOwner', [owner || accountAddress, offset, limit])
        return { ids: [...ids], positions: [...positions] }
    }
    const getPosition = (id) => read('getPosition', [id])
    const getPositions = (ids) => read('getPositions', [ids])

    // Decode the on-chain tokenURI to raw SVG bytes — mirrors
    // GreatLottoNft.getNftSVG exactly (data:application/json;base64 → JSON →
    // .image data:image/svg+xml;base64 → bytes).
    const getPositionSVG = async (id) => {
        let uri = await read('tokenURI', [id])
        uri = uri.slice('data:application/json;base64,'.length)
        uri = Buffer.from(uri, 'base64')
        uri = JSON.parse(uri)
        let img = uri.image
        img = img.slice('data:image/svg+xml;base64,'.length)
        img = Buffer.from(img, 'base64')
        return img
    }

    // ============ Admin (DEFAULT_ADMIN_ROLE) ============

    /** Current on-chain SVG renderer address. */
    const getSVGAddress = () => read('SVGAddress')

    /** changeSVGAddress(address svg) — swap the on-chain SVG renderer. */
    const changeSVGAddress = async (addr) => {
        const [tx] = await write({
            account: accountAddress,
            address: InvestmentPositionContractAddress,
            abi: InvestmentPositionABI,
            functionName: 'changeSVGAddress',
            args: [addr],
        })
        if (tx) await invalidateContractReads()
        return tx
    }

    return useStableApi({
        InvestmentPositionContractAddress,
        getPositionsByOwner,
        getPosition,
        getPositions,
        getPositionSVG,
        getSVGAddress,
        changeSVGAddress,
        error, isLoading, isSuccess, isPending, isConfirm,
    })
}
