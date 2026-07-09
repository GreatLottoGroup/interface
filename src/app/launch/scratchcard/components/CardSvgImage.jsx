'use client';

import useScratchCardNFT from '@/launch/hooks/contracts/ScratchCardNFT';
import NftSvgImage from '@/launch/components/NftSvgImage';
import { cn } from '@/lib/cn';

/**
 * Render a MINTED ScratchCard's on-chain SVG (from `tokenURI`) with a
 * click-to-enlarge lightbox.
 *
 * Thin wrapper over the product-agnostic `NftSvgImage` (which owns the lightbox):
 *  - pass `src` (a `data:image/svg+xml;base64,...` URI) when the page already
 *    fetched the SVG in bulk (e.g. via `chunkedAll`) — no per-card RPC fires.
 *  - pass `tokenId` only — self-fetches via `getNftSVG` (delegated to NftSvgImage's
 *    `fetchSvg`), used only when no `src` is supplied.
 *
 * The container is `relative w-full max-w-md aspect-[5/3]` (NftSvgImage's default
 * 5:3 + the `max-w-md` cap here) to match the on-chain card aspect ratio.
 *
 * NOTE: only for MINTED cards — a draft has no tokenId/tokenURI.
 */
export default function CardSvgImage({ tokenId, src: srcProp, className }) {
    const { getNftSVG } = useScratchCardNFT();
    const idStr = tokenId != null ? (tokenId.toString?.() ?? String(tokenId)) : null;

    // key off idStr so a tokenId change on a non-remounting host (e.g. the detail
    // pages that read tokenId from useSearchParams) forces NftSvgImage to remount
    // and re-run its fetch — its fetch effect keys on srcProp only, so without this
    // a self-fetch (`src` absent) would keep showing the previous card's artwork.
    return (
        <NftSvgImage
            key={idStr ?? 'placeholder'}
            src={srcProp}
            fetchSvg={tokenId != null ? () => getNftSVG(tokenId) : undefined}
            alt={idStr != null ? `Card #${idStr}` : 'Scratch card'}
            className={cn('max-w-md', className)}
        />
    );
}
