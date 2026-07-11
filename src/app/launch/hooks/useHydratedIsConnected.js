'use client';

import { useAccount } from 'wagmi';

import useMounted from './useMounted';

/**
 * Hydration-safe `isConnected`.
 *
 * Returns `false` during SSR (dev) / static prerender AND the first client render, then the
 * real wagmi value after mount. Use this — never raw `useAccount().isConnected` — whenever a
 * component's RENDERED MARKUP branches on connection state.
 *
 * Why: wagmi restores the wallet connection from localStorage on the client's first paint, so
 * `useAccount().isConnected` can be `true` on the client while it is always `false` on the
 * server. Branching markup on that raw value makes the server HTML and the client's first
 * render diverge → React throws "Hydration failed … Expected server HTML to contain a matching
 * <div>". Gating behind `mounted` keeps both first renders identical (disconnected), then swaps
 * to the real state in a post-hydration re-render (which never triggers a mismatch). This
 * mirrors the `connectedStatus` mounted-gate the launch template already uses.
 */
export default function useHydratedIsConnected() {
    const { isConnected } = useAccount();
    return useMounted() && isConnected;
}
