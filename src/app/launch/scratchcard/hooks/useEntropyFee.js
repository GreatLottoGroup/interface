'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import useScratchCard from '@/launch/hooks/contracts/ScratchCard';

const DEFAULT_REFRESH_MS = 10_000;

/**
 * Cache the current Pyth Entropy fee (in wei) and auto-refresh on an interval.
 *
 * Stability: `getEntropyFee` from useScratchCard is recreated on every parent
 * render (the hook doesn't memoize). To avoid restarting setInterval on every
 * render — which would collapse the cadence to "once per render" instead of
 * "once per refreshMs" — we hold the latest closure in a ref and depend only
 * on `enabled` / `refreshMs` in the polling effect.
 *
 * Why "raw" + "withBuffer": call sites need both — `withBuffer` for the tx
 * value, `raw` for display so the user sees the actual provider quote.
 */
export default function useEntropyFee({ refreshMs = DEFAULT_REFRESH_MS, enabled = true } = {}) {
    const { getEntropyFee } = useScratchCard();
    const getEntropyFeeRef = useRef(getEntropyFee);
    useEffect(() => { getEntropyFeeRef.current = getEntropyFee; }, [getEntropyFee]);

    const [fee, setFee] = useState(null);
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(false);
    const [updatedAt, setUpdatedAt] = useState(null);
    const aliveRef = useRef(true);

    const refresh = useCallback(async () => {
        if (!enabled) return null;
        setLoading(true);
        setError(null);
        try {
            const f = await getEntropyFeeRef.current();
            if (!aliveRef.current) return f;
            setFee(typeof f === 'bigint' ? f : BigInt(f ?? 0));
            setUpdatedAt(Date.now());
            return f;
        } catch (e) {
            if (!aliveRef.current) return null;
            setError(e?.shortMessage || e?.message || 'Failed to load entropy fee');
            return null;
        } finally {
            if (aliveRef.current) setLoading(false);
        }
    }, [enabled]);

    useEffect(() => {
        aliveRef.current = true;
        if (!enabled) return undefined;
        refresh();
        if (refreshMs > 0) {
            const id = setInterval(() => { refresh(); }, refreshMs);
            return () => {
                aliveRef.current = false;
                clearInterval(id);
            };
        }
        return () => { aliveRef.current = false; };
    }, [enabled, refreshMs, refresh]);

    const withBuffer = fee != null ? fee + fee / 5n : null; // 1.2× via integer math

    return { fee, withBuffer, error, loading, updatedAt, refresh };
}
