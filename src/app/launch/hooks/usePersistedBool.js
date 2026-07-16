'use client';

import { useCallback, useEffect, useState } from 'react';

import { readBoolPref, writeBoolPref } from '@/launch/lib/uiPrefs';

/**
 * A boolean state that persists to localStorage (via uiPrefs) and remembers the
 * user's last choice across navigation / refresh.
 *
 * SSR safety (the app is `output: 'export'` with wagmi `ssr: false`): state ALWAYS
 * starts at `fallback` — the same value the server prerenders — and the persisted
 * value is read only inside a mount `useEffect`, then swapped in on a post-hydration
 * re-render. Reading localStorage during render would diverge server vs client →
 * "Hydration failed" (see useMounted). Mirrors the i18nLocale mount-read pattern.
 *
 * @param {string} key - localStorage key (see uiPrefs constants)
 * @param {boolean} [fallback=true] - value before mount / when unset
 * @returns {[boolean, (next: boolean) => void]} `[value, setValue]`. NOTE: setValue takes a
 *   boolean VALUE only — it coerces via `!!next`, so unlike useState it does NOT support the
 *   functional-updater form (`setValue(prev => !prev)` would coerce the function to `true`).
 */
export default function usePersistedBool(key, fallback = true) {
    const [value, setValue] = useState(fallback);

    useEffect(() => {
        setValue(readBoolPref(key, fallback));
    }, [key, fallback]);

    const set = useCallback((next) => {
        const v = !!next;
        setValue(v);
        writeBoolPref(key, v);
    }, [key]);

    return [value, set];
}
