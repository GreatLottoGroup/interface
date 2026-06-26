import { useAccount, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'

import useWrite from '@/launch/hooks/write'
import useAddress from '@/launch/hooks/address'
import useDeadline from '@/launch/hooks/deadline'

import ScratchCardNFTABI from '@/abi/ScratchCardNFT.json'

/**
 * Reads + writes for ScratchCardNFT.sol.
 *
 * - Card / Ticket struct fields follow the on-chain layout. `Card.totalSupply`
 *   is computed at read-time on-chain (not a stored snapshot); `createdAt` is
 *   persistent.
 * - pause / unpause / stop are creator-only and require the card to exist.
 *   These set storage flags after the storage-bug fix in scratchcard-m2-issuer-queries.
 */
export default function useScratchCardNFT() {
    const config = useConfig()
    const { address: accountAddress } = useAccount()
    const { ScratchCardNFTContractAddress } = useAddress()
    const { getDeadline } = useDeadline()

    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite()

    // ============ Reads ============

    const getCard = async (tokenId) => {
        return await readContract(config, {
            address: ScratchCardNFTContractAddress,
            abi: ScratchCardNFTABI,
            functionName: 'getCard',
            args: [tokenId],
        })
    }

    // getTicket 现返回两个值 [ticket, card]（ticket 只含 tokenId/bonus/cardTokenId 引用，
    // card 为经 cardTokenId 现取的源 Card）。展平成 { ...ticket, card } 以保持消费方
    // （mine/page.js 读 entry.card / entry.bonus / entry.tokenId）的访问形状不变。
    const getTicket = async (tokenId) => {
        const [ticket, card] = await readContract(config, {
            address: ScratchCardNFTContractAddress,
            abi: ScratchCardNFTABI,
            functionName: 'getTicket',
            args: [tokenId],
        })
        return { ...ticket, card }
    }

    const isCardId = async (tokenId) =>
        readContract(config, {
            address: ScratchCardNFTContractAddress,
            abi: ScratchCardNFTABI,
            functionName: 'isCardId',
            args: [tokenId],
        })

    const isTicketId = async (tokenId) =>
        readContract(config, {
            address: ScratchCardNFTContractAddress,
            abi: ScratchCardNFTABI,
            functionName: 'isTicketId',
            args: [tokenId],
        })

    const balanceOf = async (owner, tokenId) =>
        readContract(config, {
            address: ScratchCardNFTContractAddress,
            abi: ScratchCardNFTABI,
            functionName: 'balanceOf',
            args: [owner, tokenId],
        })

    const totalSupply = async (tokenId) =>
        readContract(config, {
            address: ScratchCardNFTContractAddress,
            abi: ScratchCardNFTABI,
            functionName: 'totalSupply',
            args: [tokenId],
        })

    // owner enumeration
    const balanceOfCards = async (owner) =>
        readContract(config, {
            address: ScratchCardNFTContractAddress,
            abi: ScratchCardNFTABI,
            functionName: 'balanceOfCards',
            args: [owner ?? accountAddress],
        })

    const balanceOfTickets = async (owner) =>
        readContract(config, {
            address: ScratchCardNFTContractAddress,
            abi: ScratchCardNFTABI,
            functionName: 'balanceOfTickets',
            args: [owner ?? accountAddress],
        })

    const tokenOfOwnerByIndexOfCards = async (owner, index) =>
        readContract(config, {
            address: ScratchCardNFTContractAddress,
            abi: ScratchCardNFTABI,
            functionName: 'tokenOfOwnerByIndexOfCards',
            args: [owner ?? accountAddress, index],
        })

    const tokenOfOwnerByIndexOfTickets = async (owner, index) =>
        readContract(config, {
            address: ScratchCardNFTContractAddress,
            abi: ScratchCardNFTABI,
            functionName: 'tokenOfOwnerByIndexOfTickets',
            args: [owner ?? accountAddress, index],
        })

    // global enumeration
    const totalSupplyOfCards = async () =>
        readContract(config, {
            address: ScratchCardNFTContractAddress,
            abi: ScratchCardNFTABI,
            functionName: 'totalSupplyOfCards',
        })

    const tokenByIndexOfCards = async (index) =>
        readContract(config, {
            address: ScratchCardNFTContractAddress,
            abi: ScratchCardNFTABI,
            functionName: 'tokenByIndexOfCards',
            args: [index],
        })

    // creator enumeration (M2 §7.1.1)
    const balanceOfCardsByCreator = async (creator) =>
        readContract(config, {
            address: ScratchCardNFTContractAddress,
            abi: ScratchCardNFTABI,
            functionName: 'balanceOfCardsByCreator',
            args: [creator ?? accountAddress],
        })

    const tokenOfCreatorByIndex = async (creator, index) =>
        readContract(config, {
            address: ScratchCardNFTContractAddress,
            abi: ScratchCardNFTABI,
            functionName: 'tokenOfCreatorByIndex',
            args: [creator ?? accountAddress, index],
        })

    /**
     * Convenience helper: list ALL card tokenIds for `creator` in one round trip.
     * Uses `balanceOfCardsByCreator` for length, then sequential `tokenOfCreatorByIndex`
     * (Promise.all). Acceptable for typical issuer card counts (<= ~50); for larger
     * sets, prefer event-log indexing.
     */
    const listCreatorCardIds = async (creator) => {
        const len = await balanceOfCardsByCreator(creator)
        const n = Number(len)
        if (n === 0) return []
        const indices = Array.from({ length: n }, (_, i) => BigInt(i))
        return await Promise.all(indices.map((i) => tokenOfCreatorByIndex(creator, i)))
    }

    // On-chain SVG: tokenURI returns base64(JSON{ image: base64(svg) }). Decode
    // to raw SVG bytes (Buffer). Same shape/decode as GreatLottoNft.getNftSVG.
    const getNftSVG = async (tokenId) => {
        let uri = await readContract(config, {
            address: ScratchCardNFTContractAddress,
            abi: ScratchCardNFTABI,
            functionName: 'tokenURI',
            args: [tokenId],
        })
        uri = uri.slice('data:application/json;base64,'.length)
        uri = JSON.parse(Buffer.from(uri, 'base64'))
        let img = uri.image.slice('data:image/svg+xml;base64,'.length)
        return Buffer.from(img, 'base64')
    }

    // current NFT SVG renderer address (admin-set)
    const getNFTSVGAddress = async () =>
        readContract(config, {
            address: ScratchCardNFTContractAddress,
            abi: ScratchCardNFTABI,
            functionName: 'NFTSVGAddress',
        })

    // ============ Writes (creator-only) ============

    // ============ Admin (DEFAULT_ADMIN_ROLE) ============

    /** changeNFTSVGAddress(address nftsvg) — swap the on-chain SVG renderer. */
    const changeNFTSVGAddress = async (addr) => {
        const [tx] = await write({
            account: accountAddress,
            address: ScratchCardNFTContractAddress,
            abi: ScratchCardNFTABI,
            functionName: 'changeNFTSVGAddress',
            args: [addr],
        })
        return tx
    }

    const pauseCard = async (tokenId) => {
        const [tx, status] = await write({
            account: accountAddress,
            address: ScratchCardNFTContractAddress,
            abi: ScratchCardNFTABI,
            functionName: 'pauseCard',
            args: [tokenId, await getDeadline()],
        })
        return [tx, status]
    }

    const unpauseCard = async (tokenId) => {
        const [tx, status] = await write({
            account: accountAddress,
            address: ScratchCardNFTContractAddress,
            abi: ScratchCardNFTABI,
            functionName: 'unpauseCard',
            args: [tokenId, await getDeadline()],
        })
        return [tx, status]
    }

    return {
        // reads
        getCard,
        getTicket,
        isCardId,
        isTicketId,
        balanceOf,
        totalSupply,
        balanceOfCards,
        balanceOfTickets,
        tokenOfOwnerByIndexOfCards,
        tokenOfOwnerByIndexOfTickets,
        totalSupplyOfCards,
        tokenByIndexOfCards,
        balanceOfCardsByCreator,
        tokenOfCreatorByIndex,
        listCreatorCardIds,
        getNftSVG,
        getNFTSVGAddress,

        // writes
        changeNFTSVGAddress,
        pauseCard,
        unpauseCard,

        // state
        error,
        isLoading,
        isSuccess,
        isPending,
        isConfirm,
    }
}
