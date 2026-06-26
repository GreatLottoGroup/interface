'use client';

import { useState, useEffect } from 'react';

import useScratchCardNFT from '@/launch/hooks/contracts/ScratchCardNFT';
import { cn } from '@/lib/cn';

/**
 * Render a MINTED ScratchCard's on-chain SVG (from `tokenURI`).
 *
 * Two modes:
 *  - pass `src` (a `data:image/svg+xml;base64,...` URI) when the page already
 *    fetched the SVG in bulk (e.g. via `chunkedAll`) — no per-card RPC fires.
 *  - pass `tokenId` only — the component self-fetches via `getNftSVG`.
 *
 * The container className mirrors CardArtwork's `relative w-full max-w-md
 * aspect-[5/3]` so layout is preserved when swapping it in for minted cards.
 *
 * NOTE: not for the issue-time DRAFT preview — a draft has no tokenId/tokenURI.
 * That path keeps using <CardArtwork card={cardDraft} />.
 */
export default function CardSvgImage({ tokenId, src: srcProp, className }) {
    const { getNftSVG } = useScratchCardNFT();
    const [src, setSrc] = useState(srcProp ?? null);

    useEffect(() => {
        if (srcProp != null) { setSrc(srcProp); return; }
        if (tokenId == null) return;
        let alive = true;
        (async () => {
            try {
                const svg = await getNftSVG(tokenId);
                if (alive) setSrc(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`);
            } catch { /* leave placeholder */ }
        })();
        return () => { alive = false; };
        // getNftSVG is recreated per render (hook return not memoized); key off
        // the stable tokenId / srcProp instead to avoid a refetch loop.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tokenId?.toString?.() ?? String(tokenId), srcProp]);

    const wrapClass = cn('relative w-full max-w-md aspect-[5/3]', className);

    if (!src) {
        return (
            <div
                className={cn(wrapClass, 'rounded-lg bg-bg-overlay/40 border border-border-subtle/60')}
                aria-hidden
            />
        );
    }
    return (
        <div className={wrapClass}>
            <img
                alt={tokenId != null ? `Card #${tokenId.toString()}` : 'Scratch card'}
                src={src}
                className="absolute inset-0 w-full h-full rounded-lg shadow-lg object-contain"
            />
        </div>
    );
}
