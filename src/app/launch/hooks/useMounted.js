'use client';

import { useEffect, useState } from 'react';

/**
 * `false` during SSR (dev) / static prerender AND the first client render, then `true` after
 * mount. Use this to gate any RENDER that depends on client-only / persisted state which the
 * server can't know — most importantly the wallet CHAIN.
 *
 * Why chain matters here: the app is `output: 'export'` with wagmi `ssr: false`, so the HTML is
 * prerendered with the DEFAULT chain (first in the chains list, no localStorage), while the
 * client reads the persisted `chainId` from `wagmi.store` synchronously on its first render.
 * Any component that branches its markup on a chain-dependent value (e.g. `ScratchCardContract-
 * Address` from useAddress) therefore diverges between server and client → "Hydration failed".
 * Gating such a branch behind `useMounted()` keeps both first renders on a chain-independent
 * placeholder, then swaps to the real (chain-resolved) content in a post-hydration re-render.
 */
export default function useMounted() {
    const [mounted, setMounted] = useState(false);
    useEffect(() => { setMounted(true); }, []);
    return mounted;
}
