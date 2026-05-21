'use client';

import { useEffect, useState } from 'react';

// Tailwind-aligned breakpoints; semantics mirror the previous MUI-based hook.
//   isMobile  — viewport < md (768px)
//   isTablet  — viewport >= sm (640px) ... overlaps with isDesktop, same as before
//   isDesktop — viewport >= lg (1024px)
const QUERY_MOBILE  = '(max-width: 767px)';
const QUERY_TABLET  = '(min-width: 640px)';
const QUERY_DESKTOP = '(min-width: 1024px)';

function useMatchMedia(query, fallback = false) {
    const [match, setMatch] = useState(fallback);

    useEffect(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return;
        const mq = window.matchMedia(query);
        const update = () => setMatch(mq.matches);
        update();
        mq.addEventListener?.('change', update);
        return () => mq.removeEventListener?.('change', update);
    }, [query]);

    return match;
}

export function useMediaQueryContext() {
    const isMobile  = useMatchMedia(QUERY_MOBILE);
    const isTablet  = useMatchMedia(QUERY_TABLET);
    const isDesktop = useMatchMedia(QUERY_DESKTOP);
    return { isMobile, isTablet, isDesktop };
}
