'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';

import { cn } from '@/lib/cn';

export default function Pager({ page, pageCount, setPage, className }) {
    if (pageCount <= 1) return null;

    const btn =
        'p-1.5 rounded text-fg-muted hover:text-fg hover:bg-bg-overlay/60 disabled:opacity-40 disabled:pointer-events-none';

    return (
        <div className={cn('mt-4 flex items-center justify-center gap-3 text-xs text-fg-muted', className)}>
            <button
                type="button"
                className={btn}
                aria-label="Previous page"
                disabled={page <= 0}
                onClick={() => setPage(page - 1)}
            >
                <ChevronLeft size={16} />
            </button>
            <span>{page + 1} / {pageCount}</span>
            <button
                type="button"
                className={btn}
                aria-label="Next page"
                disabled={page >= pageCount - 1}
                onClick={() => setPage(page + 1)}
            >
                <ChevronRight size={16} />
            </button>
        </div>
    );
}
