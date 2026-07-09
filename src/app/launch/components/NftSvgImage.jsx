'use client';

import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

import { cn } from '@/lib/cn';

/**
 * Product-agnostic on-chain NFT SVG renderer with a click-to-enlarge lightbox.
 *
 * Two ways to supply the image:
 *  - `src`: a ready `data:image/svg+xml;base64,...` URI (batch-prefetch path — no
 *    per-item RPC fires here).
 *  - `fetchSvg`: an async `() => rawSvgBytes` (Buffer/Uint8Array/string). Used only
 *    when `src` is absent; the component base64-encodes it into a data URI.
 *
 * Clicking the image opens a portal lightbox with the enlarged SVG, closable via
 * Escape, backdrop click, or the × control; body scroll is locked while open.
 * No product-namespace coupling lives here.
 *
 * `aspect` sets the thumbnail box ratio (default `aspect-[5/3]` for scratch/lottery
 * cards; pass e.g. `aspect-square` for near-square artwork like investment positions).
 * `testId` overrides the clickable-image `data-testid` (default keeps the shared
 * `ticket-nft-image` so existing unit/e2e selectors keep matching).
 */
export default function NftSvgImage({ src: srcProp, fetchSvg, alt = 'NFT', className, aspect = 'aspect-[5/3]', testId = 'ticket-nft-image' }) {
    const [src, setSrc] = useState(srcProp ?? null);
    const [open, setOpen] = useState(false);

    // In `src` mode the prop is authoritative (including a null → placeholder). Only self-fetch
    // when NO `src` prop is passed at all (srcProp === undefined) and a fetcher is given.
    useEffect(() => {
        if (srcProp !== undefined) { setSrc(srcProp); return undefined; }
        if (typeof fetchSvg !== 'function') return undefined;
        let alive = true;
        (async () => {
            try {
                const bytes = await fetchSvg();
                if (alive && bytes != null) {
                    setSrc(`data:image/svg+xml;base64,${Buffer.from(bytes).toString('base64')}`);
                }
            } catch { /* leave placeholder */ }
        })();
        return () => { alive = false; };
        // fetchSvg identity is unstable (hook return); key off srcProp only.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [srcProp]);

    const close = useCallback(() => setOpen(false), []);

    // If the image disappears while the lightbox is open, close it (else the scroll-lock effect's
    // cleanup never runs and body scroll stays stuck).
    useEffect(() => { if (!src && open) setOpen(false); }, [src, open]);

    // Escape-to-close + body scroll lock while the lightbox is open.
    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => { if (e.key === 'Escape') close(); };
        window.addEventListener('keydown', onKey);
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            window.removeEventListener('keydown', onKey);
            document.body.style.overflow = prevOverflow;
        };
    }, [open, close]);

    const wrapClass = cn('relative w-full', aspect, className);

    if (!src) {
        return (
            <div
                className={cn(wrapClass, 'rounded-lg bg-bg-overlay/40 border border-border-subtle/60')}
                aria-hidden
            />
        );
    }

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                aria-label={alt}
                data-testid={testId}
                className={cn(wrapClass, 'block cursor-zoom-in rounded-lg overflow-hidden focus:outline-none focus:ring-2 focus:ring-accent-cyan/50')}
            >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={alt} className="absolute inset-0 w-full h-full object-contain" />
            </button>

            {open && typeof document !== 'undefined' && createPortal(
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={alt}
                    data-testid="nft-lightbox"
                    className="fixed inset-0 z-50 flex items-center justify-center p-4"
                >
                    {/* Backdrop is a real button → keyboard-accessible close; clicking it (around the
                        image) closes. The image sits above it (z-10) so clicking the image does nothing. */}
                    <button
                        type="button"
                        onClick={close}
                        aria-label="Close"
                        data-testid="nft-lightbox-backdrop"
                        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
                    />
                    <button
                        type="button"
                        onClick={close}
                        aria-label="Close"
                        data-testid="nft-lightbox-close"
                        className="absolute top-4 right-4 z-20 inline-flex items-center justify-center h-10 w-10 rounded-full bg-white/10 text-white hover:bg-white/20"
                    >
                        <X size={20} />
                    </button>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src={src}
                        alt={alt}
                        className="relative z-10 max-h-[90vh] max-w-[90vw] object-contain rounded-lg shadow-2xl pointer-events-none"
                    />
                </div>,
                document.body,
            )}
        </>
    );
}
