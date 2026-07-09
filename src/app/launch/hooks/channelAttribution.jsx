'use client';

import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useChainId } from 'wagmi';
import { useSearchParams } from 'next/navigation';

import useSalesChannel from '@/launch/hooks/contracts/SalesChannel';
import {
    readChannelAttribution,
    writeChannelAttribution,
    clearChannelAttribution,
} from '@/lib/channelAttribution';

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

const ChannelAttributionContext = createContext({ channelId: 0n, channelData: null });

/**
 * Resolves the effective, on-chain-validated sales channel for the current visitor
 * and shares it via context so BOTH buy flows (lottery + scratchcard) read one
 * source of truth. Mounted in /launch/layout.js (which does NOT remount across
 * sub-route navigation), so the resolved channel survives client-side `<Link>` hops.
 *
 * Self-sufficient (design D2): it reads the current URL's `?chn` itself (URL wins,
 * last-touch), falling back to persisted localStorage when the URL has none — so it
 * does NOT depend on ChannelCapture's effect having run first (which would race on a
 * direct deep-link, since localStorage.setItem triggers no re-render).
 *
 * On-chain validation is load-bearing, not cosmetic (design D4): an unregistered
 * non-zero channelId reverts (SalesChannelInvalid) at the contract, so an unknown id
 * is gated to 0n BEFORE it can reach buyParam/issueParam. RPC failure (can't tell) →
 * 0n this pass but the stored referral is KEPT for a later retry.
 *
 * `useSearchParams` opts this into client rendering, so the Provider (or its subtree)
 * MUST sit under a <Suspense> boundary in the layout (static export).
 */
export function ChannelAttributionProvider({ children }) {
    const searchParams = useSearchParams();
    const chainId = useChainId();
    const { getChannelById } = useSalesChannel();

    // URL is the inbound signal and wins over storage (last-touch).
    const urlRaw = searchParams?.get('chn');
    const urlN = Number(urlRaw);
    const urlId = (urlRaw != null && Number.isInteger(urlN) && urlN > 0) ? urlN : 0;

    const [channelId, setChannelId] = useState(0n);
    const [channelData, setChannelData] = useState(null);
    const prevChainRef = useRef(chainId);

    useEffect(() => {
        // Fail-closed on chain switch: a channel validated on the previous chain may be
        // unregistered (or a different owner) on the new one, and an unregistered non-zero
        // channelId would revert (SalesChannelInvalid). Drop attribution until re-validation
        // against the new chain completes. Only on an ACTUAL chain change (not URL nav), so
        // normal client-side navigation never flickers.
        if (prevChainRef.current !== chainId) {
            prevChainRef.current = chainId;
            setChannelId(0n);
            setChannelData(null);
        }

        // Resolve the raw candidate id: valid URL `chn` (also refresh last-touch) or storage.
        let rawId = urlId;
        if (urlId > 0) writeChannelAttribution(urlId);
        else rawId = readChannelAttribution() || 0;

        if (!rawId || rawId <= 0) {
            setChannelId((prev) => (prev === 0n ? prev : 0n));
            setChannelData((prev) => (prev === null ? prev : null));
            return;
        }

        let alive = true;
        (async () => {
            try {
                const [addr, name] = await getChannelById(rawId);
                if (!alive) return;
                if (addr && addr !== ZERO_ADDRESS) {
                    const next = BigInt(rawId);
                    setChannelId((prev) => (prev === next ? prev : next));
                    // Keep channelData reference-stable when the resolved channel is unchanged.
                    setChannelData((prev) =>
                        (prev && prev.id === rawId && prev.addr === addr && prev.name === name)
                            ? prev
                            : { id: rawId, addr, name });
                } else {
                    // Proven not a channel → gate to 0 and drop the stale referral.
                    clearChannelAttribution();
                    setChannelId((prev) => (prev === 0n ? prev : 0n));
                    setChannelData((prev) => (prev === null ? prev : null));
                }
            } catch {
                // RPC failure — cannot decide. Attribute nobody this pass, KEEP storage, retry later.
                if (!alive) return;
                setChannelId((prev) => (prev === 0n ? prev : 0n));
                setChannelData((prev) => (prev === null ? prev : null));
            }
        })();
        return () => { alive = false; };
        // Re-resolve on URL change and chain switch (cross-chain re-validation). getChannelById is
        // a useStableApi-stabilized identity and intentionally omitted.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [urlId, chainId]);

    const value = useMemo(() => ({ channelId, channelData }), [channelId, channelData]);

    return (
        <ChannelAttributionContext.Provider value={value}>
            {children}
        </ChannelAttributionContext.Provider>
    );
}

/**
 * Read the effective sales channel.
 * @returns {{ channelId: bigint, channelData: ({id:number,addr:string,name:string}|null) }}
 *   channelId is 0n when there is no attributed / validated channel.
 */
export function useChannelAttribution() {
    return useContext(ChannelAttributionContext);
}
