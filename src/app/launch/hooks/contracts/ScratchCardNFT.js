import { useAccount, useChainId, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'
import { useQueryClient } from '@tanstack/react-query'

import useWrite from '@/launch/hooks/write'
import useStableApi from '@/launch/hooks/useStableApi'
import useAddress from '@/launch/hooks/address'
import useDeadline from '@/launch/hooks/deadline'

import { readKey, readKeyPrefix } from '@/launch/hooks/contracts/queryKeys'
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
    const chainId = useChainId()
    const queryClient = useQueryClient()
    const { address: accountAddress } = useAccount()
    const { ScratchCardNFTContractAddress, ScratchCardContractAddress } = useAddress()
    const { getDeadline } = useDeadline()

    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite()

    // Cache-backed read (cache-contract-reads-react-query, design D1): route reads through
    // fetchQuery so they dedupe + hit the shared 60s cache, keeping the imperative call shape.
    const cachedRead = (functionName, args = []) =>
        queryClient.fetchQuery({
            queryKey: readKey({ chainId, address: ScratchCardNFTContractAddress, functionName, args }),
            queryFn: () => readContract(config, {
                address: ScratchCardNFTContractAddress, abi: ScratchCardNFTABI, functionName, args,
            }),
        })

    // Precise unit for the NFT contract (design D2): pause/unpause/svg-swap touch several
    // card/enumeration views; invalidate this contract's read prefix, leaving other contracts
    // and pages untouched.
    const invalidateContractReads = () => {
        const tasks = [queryClient.invalidateQueries({
            queryKey: readKeyPrefix({ chainId, address: ScratchCardNFTContractAddress }),
        })]
        // Cross-contract (design D2): pause/unpause flip card status, but the card's
        // isPaused/isStopped is surfaced via getCardOverview on the SEPARATE ScratchCard
        // contract. Without invalidating its prefix too, the manage-cards detail page's
        // post-write refresh() would show the old status for up to the 60s cache window.
        if (ScratchCardContractAddress) {
            tasks.push(queryClient.invalidateQueries({
                queryKey: readKeyPrefix({ chainId, address: ScratchCardContractAddress }),
            }))
        }
        return Promise.all(tasks)
    }

    // ============ Reads ============

    const getCard = async (tokenId) => cachedRead('getCard', [tokenId])

    // getTicket 现返回两个值 [ticket, card]（ticket 只含 tokenId/bonus/cardTokenId 引用，
    // card 为经 cardTokenId 现取的源 Card）。展平成 { ...ticket, card } 以保持消费方
    // （mine/page.js 读 entry.card / entry.bonus / entry.tokenId）的访问形状不变。
    const getTicket = async (tokenId) => {
        const [ticket, card] = await cachedRead('getTicket', [tokenId])
        return { ...ticket, card }
    }

    const isCardId = async (tokenId) => cachedRead('isCardId', [tokenId])

    const isTicketId = async (tokenId) => cachedRead('isTicketId', [tokenId])

    const balanceOf = async (owner, tokenId) => cachedRead('balanceOf', [owner, tokenId])

    const totalSupply = async (tokenId) => cachedRead('totalSupply', [tokenId])

    // owner enumeration
    const balanceOfCards = async (owner) => cachedRead('balanceOfCards', [owner ?? accountAddress])

    const balanceOfTickets = async (owner) => cachedRead('balanceOfTickets', [owner ?? accountAddress])

    const tokenOfOwnerByIndexOfCards = async (owner, index) =>
        cachedRead('tokenOfOwnerByIndexOfCards', [owner ?? accountAddress, index])

    const tokenOfOwnerByIndexOfTickets = async (owner, index) =>
        cachedRead('tokenOfOwnerByIndexOfTickets', [owner ?? accountAddress, index])

    // global enumeration (card-status-paged-query): registered at create, never removed —
    // "all created cards" (incl. unsold / sold-out / stopped), NOT "cards with live supply".
    const totalCards = async () => cachedRead('totalCards')

    const cardByIndex = async (index) => cachedRead('cardByIndex', [index])

    // creator enumeration (M2 §7.1.1)
    const balanceOfCardsByCreator = async (creator) =>
        cachedRead('balanceOfCardsByCreator', [creator ?? accountAddress])

    const tokenOfCreatorByIndex = async (creator, index) =>
        cachedRead('tokenOfCreatorByIndex', [creator ?? accountAddress, index])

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
        let uri = await cachedRead('tokenURI', [tokenId])
        uri = uri.slice('data:application/json;base64,'.length)
        uri = JSON.parse(Buffer.from(uri, 'base64'))
        let img = uri.image.slice('data:image/svg+xml;base64,'.length)
        return Buffer.from(img, 'base64')
    }

    // current NFT SVG renderer address (admin-set)
    const getNFTSVGAddress = async () => cachedRead('NFTSVGAddress')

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
        if (tx) await invalidateContractReads()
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
        if (status === 'success') await invalidateContractReads()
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
        if (status === 'success') await invalidateContractReads()
        return [tx, status]
    }

    return useStableApi({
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
        totalCards,
        cardByIndex,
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
    })
}
