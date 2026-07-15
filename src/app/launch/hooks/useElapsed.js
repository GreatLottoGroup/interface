'use client';

import { useSyncExternalStore } from 'react';

/**
 * Shared elapsed-time hook for async-draw progress UIs (scratchcard DrawProgress +
 * lottery ticket in-flight area). Formats seconds-since-`requestedAtSec` as
 * `12s` / `1m 3s` / `2h 5m`. Product-agnostic; kept in the shared hooks dir so both
 * products render the SAME live timer off ONE module-scoped 1-Hz tick.
 *
 * Why useSyncExternalStore over a per-instance setInterval: every mounted progress
 * tile subscribes to a single shared interval, so N tiles cost one timer (and SSR
 * gets a stable snapshot).
 */

// Module-scoped 1-Hz tick shared by every subscriber.
const tickSubscribers = new Set();
let tickInterval = null;
let tickNow = Math.floor(Date.now() / 1000);

function subscribeToTick(cb) {
    tickSubscribers.add(cb);
    if (tickSubscribers.size === 1 && typeof window !== 'undefined') {
        // Refresh now so a tile mounting after the interval was torn down (all tiles had unmounted,
        // freezing tickNow) doesn't render a stale elapsed for up to 1s before the first interval tick.
        tickNow = Math.floor(Date.now() / 1000);
        tickInterval = setInterval(() => {
            tickNow = Math.floor(Date.now() / 1000);
            for (const sub of tickSubscribers) sub();
        }, 1000);
    }
    return () => {
        tickSubscribers.delete(cb);
        if (tickSubscribers.size === 0 && tickInterval !== null) {
            clearInterval(tickInterval);
            tickInterval = null;
        }
    };
}

export function useElapsed(requestedAtSec) {
    const now = useSyncExternalStore(
        subscribeToTick,
        () => tickNow,
        () => Math.floor(Date.now() / 1000),
    );
    if (!requestedAtSec) return '0s';
    const d = Math.max(0, now - Number(requestedAtSec));
    if (d < 60) return `${d}s`;
    if (d < 3600) return `${Math.floor(d / 60)}m ${d % 60}s`;
    const h = Math.floor(d / 3600);
    const m = Math.floor((d % 3600) / 60);
    return `${h}h ${m}m`;
}

export default useElapsed;
