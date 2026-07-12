'use client';

import { useEffect, useMemo, useState } from 'react';

export function usePagedItems(items, pageSize = 20, resetKey) {
    const total = items?.length ?? 0;
    const pageCount = Math.max(1, Math.ceil(total / pageSize));

    const [page, setPage] = useState(0);

    // Reset to first page on an INTENTIONAL context change (tab / sort), keyed on
    // resetKey only. Deliberately NOT on `total`: a mere item-count change (a card
    // drawn, a ticket resolved, a refresh returning ±1 row) should not bounce a
    // paginated user back to page 1 — shrink is handled by the clamp below.
    useEffect(() => {
        setPage(0);
    }, [resetKey]);

    // Keep the page in range when the dataset shrinks below it. Functional updater
    // so this can never race/override the reset effect above.
    useEffect(() => {
        setPage((p) => Math.min(p, pageCount - 1));
    }, [pageCount]);

    const pageItems = useMemo(
        () => (items ?? []).slice(page * pageSize, page * pageSize + pageSize),
        [items, page, pageSize]
    );

    return { page, setPage, pageItems, pageCount, total };
}
