'use client';

import { useEffect } from 'react';
import { useSearchParams } from 'next/navigation';

import { writeChannelAttribution } from '@/lib/channelAttribution';

/**
 * Site-wide sales-channel referral capture. Reads `?chn=<id>` from ANY page —
 * including the marketing homepage at `${origin}?chn=`, which renders under the root
 * layout with no wagmi — and persists a valid positive-integer id to localStorage
 * (last-touch). Performs NO on-chain validation; the /launch ChannelAttributionProvider
 * validates the id before it is ever threaded into a purchase.
 *
 * Renders nothing. MUST be mounted under a <Suspense> boundary: useSearchParams opts
 * its subtree out of static prerender under `output: 'export'`.
 */
export default function ChannelCapture() {
    const searchParams = useSearchParams();
    useEffect(() => {
        const raw = searchParams?.get('chn');
        if (raw == null) return;
        const n = Number(raw);
        if (Number.isInteger(n) && n > 0) writeChannelAttribution(n);
    }, [searchParams]);
    return null;
}
