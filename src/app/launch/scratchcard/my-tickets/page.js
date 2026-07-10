'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Redirect stub — my-tickets has been merged into the my-cards hub's Drawn filter
 * (openspec change: scratchcard-draw-reveal-redesign). Kept so bookmarks / old links
 * to /launch/scratchcard/my-tickets don't 404 under static export (client-side
 * router.replace, no server redirect available).
 */
export default function ScratchCardMyTicketsRedirect() {
    const router = useRouter();
    useEffect(() => {
        router.replace('/launch/scratchcard/my-cards?tab=drawn');
    }, [router]);
    return null;
}
