'use client';

import { useEffect, useMemo, useRef } from 'react'

/**
 * Stabilize a hook's return object so its identity is safe to place in a consumer's
 * dependency array (useEffect / useCallback / useMemo).
 *
 * WHY: the contract hooks rebuild their return object — with fresh function
 * closures — on every render. A consumer that lists the whole object in a
 * dependency array (e.g. `useCallback(refresh, [nft])` + `useEffect(refresh,
 * [refresh])`) therefore sees a brand-new identity every render, which re-fires the
 * effect every render → setState → re-render → "Maximum update depth exceeded".
 * (Original incidents: lottery my-tickets `tickets.js` and scratchcard `my-cards`.)
 *
 * HOW: this wrapper returns an object whose FUNCTION properties are stable across
 * renders — each is a thin wrapper that delegates to the LATEST closure via a ref,
 * so calls always run the newest logic with the newest captured values (no stale
 * closures). NON-function properties (reactive status like error/isLoading/... and
 * static values like contract addresses) are re-exposed on every change, and they
 * alone drive the result's identity. So the identity only changes when a
 * non-function value changes — stable at idle, which is exactly what breaks the
 * loop. During a write the status flips a few times → identity churns briefly →
 * harmless (react-query-cached reads).
 *
 * Assumes `fresh` has a stable key set across renders and that its non-function
 * values are primitives / stable references (true for every contract hook here —
 * they return read/write functions plus status booleans, an error, and address
 * strings). A non-function value that is a fresh object/array each render would
 * still churn the identity; none of the current hooks do that.
 *
 * @param {Object} fresh  the freshly-built hook API (rebuilt every render)
 * @returns {Object} an equivalent object whose identity is stable at idle
 */
export default function useStableApi(fresh) {
    // Latest snapshot the stable wrappers delegate to. Seeded via useRef(fresh) so
    // first render / SSR (where effects don't run) already sees the current closures,
    // then refreshed after every commit. Writing it in an effect — not during render —
    // keeps render pure (no torn read under concurrent rendering) and, unlike
    // useLayoutEffect, emits no "does nothing on the server" warning during the
    // static-export prerender.
    const latestRef = useRef(fresh)
    useEffect(() => { latestRef.current = fresh })

    // Build the stable function wrappers exactly once, via React's blessed lazy-ref
    // init (`if (ref.current === null) …`). A ref is a HARD identity guarantee — unlike
    // useMemo([]), which React documents as a discardable perf hint, not a semantic
    // guarantee. Each wrapper delegates to latestRef.current[key] so closures never go stale.
    const fnsRef = useRef(null)
    if (fnsRef.current === null) {
        const out = {}
        for (const key of Object.keys(fresh)) {
            if (typeof fresh[key] === 'function') {
                out[key] = (...args) => latestRef.current[key](...args)
            }
        }
        fnsRef.current = out
    }

    // Non-function (reactive) values drive the result identity: recompute the exposed
    // object only when one of them changes. useMemo here is ordinary reactive
    // memoization (reliable for a mounted component); the once-built wrappers above are
    // what carry the hard stability guarantee.
    const reactiveEntries = Object.entries(fresh).filter(([, v]) => typeof v !== 'function')
    const reactiveValues = reactiveEntries.map(([, v]) => v)

    return useMemo(
        () => ({ ...fnsRef.current, ...Object.fromEntries(reactiveEntries) }),
        // reactiveValues has a stable length/order (fixed key set); spreading it as
        // deps is the intent — exhaustive-deps can't see through the spread, and
        // fnsRef.current is intentionally omitted (permanently stable).
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [...reactiveValues],
    )
}
