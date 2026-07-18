'use client';

// Live client-side preview of the ScratchCard NFT face for the issue form. Builds the SVG
// locally from the chosen hue (see lib/cardFaceSvg — mirrors the on-chain ColorPalette/NFTSVG)
// and hands a ready data URI to the shared <NftSvgImage>, so NO chain read fires (the card has
// no tokenId yet). This is an approximate preview; the on-chain art is authoritative post-issue.

import { useMemo } from 'react';
import NftSvgImage from '@/launch/components/NftSvgImage';
import { buildCardFaceSvg } from '@/launch/scratchcard/lib/cardFaceSvg';

// Sample awards used when the issuer hasn't filled the awards table yet (awards live in STEP 02).
// The point of the preview is to show the color effect, so a complete-looking face is enough.
const PLACEHOLDER_AWARDS = [[200, 1], [50, 5], [20, 30], [5, 200]];

export default function CardFacePreview({ hue = 46, name, price, awards, quantity, alt = 'Card preview', className, zoomable = true }) {
    const src = useMemo(() => {
        const previewName = (name && String(name).trim()) || 'Lucky Star';
        const previewPrice = Number(price) > 0 ? Number(price) : 10;
        const hasAwards = Array.isArray(awards) && awards.length > 0;
        const previewAwards = hasAwards
            ? awards.map(([a, c]) => [Number(a), Number(c)])
            : PLACEHOLDER_AWARDS;
        const sumCount = previewAwards.reduce((a, [, c]) => a + c, 0);
        const q = Number(quantity) > 0 ? Number(quantity) : 5000;
        const previewQty = Math.max(q, sumCount + 1); // keep odds/win-rate ≤ 100% for the preview

        const svg = buildCardFaceSvg({
            hue,
            state: 'fresh',
            name: previewName,
            price: previewPrice,
            awards: previewAwards,
            quantity: previewQty,
            tokenId: '—',
        });
        return `data:image/svg+xml,${encodeURIComponent(svg)}`;
    }, [hue, name, price, awards, quantity]);

    return <NftSvgImage src={src} alt={alt} aspect="aspect-[29/52]" className={className} zoomable={zoomable} />;
}
