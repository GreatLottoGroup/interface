'use client';

import { useState, useRef } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/cn'

const pageSize = 10;
const pageMaxShow = 3;

export function usePageNav() {

    const [pageCount, setPageCount] = useState(0)
    const [pageCurrent, setPageCurrent] = useState(1)

    const getPageNavInfo = (count) => {
        const _pageCount = Math.ceil(count / pageSize);
        let startIndex = (pageCurrent - 1) * pageSize;
        let endIndex = pageCurrent * pageSize;
        if (endIndex > count) endIndex = count;
        setPageCount(_pageCount);
        return [_pageCount, startIndex, endIndex];
    }

    return {
        getPageNavInfo,
        pageCount,
        pageCurrent,
        setPageCount,
        setPageCurrent,
        pageSize,
    }
}

const navBtnBase = cn(
    'inline-flex items-center justify-center min-w-9 h-9 px-2 rounded-md text-sm',
    'border border-border-subtle bg-bg-overlay text-fg-secondary',
    'hover:text-fg hover:border-border-strong transition-colors',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan',
    'disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:text-fg-secondary disabled:hover:border-border-subtle'
);

const navBtnActive = 'bg-accent-cyan/15 text-accent-cyan border-accent-cyan/40 hover:text-accent-cyan hover:border-accent-cyan/40';

export function PageNav({ pageCurrent, pageCount, setPageCurrent }) {

    const pageGoNumberEl = useRef(null);

    if (!pageCount || pageCount <= 1) return null;

    const items = [];
    let skip = false;
    for (let i = 1; i <= pageCount; i++) {
        if (
            i <= pageMaxShow ||
            i > pageCount - pageMaxShow ||
            (i >= pageCurrent - pageMaxShow && i <= pageCurrent + pageMaxShow)
        ) {
            skip = false;
            const active = i === pageCurrent;
            items.push(
                <button
                    key={i}
                    type="button"
                    onClick={() => { if (!active) setPageCurrent(i); }}
                    className={cn(navBtnBase, active && navBtnActive, 'font-mono')}
                >
                    {i}
                </button>
            );
        } else {
            if (!skip) {
                items.push(
                    <span key={`ellipsis-${i}`} className="inline-flex items-center justify-center w-7 h-9 text-fg-muted text-sm select-none">
                        …
                    </span>
                );
            }
            skip = true;
        }
    }

    return (
        <nav className="flex items-center justify-end gap-1.5 flex-wrap">
            <button
                type="button"
                disabled={pageCurrent === 1}
                onClick={() => pageCurrent > 1 && setPageCurrent(pageCurrent - 1)}
                aria-label="Previous page"
                className={navBtnBase}
            >
                <ChevronLeft size={14} />
            </button>

            {items}

            <button
                type="button"
                disabled={pageCurrent === pageCount}
                onClick={() => pageCurrent < pageCount && setPageCurrent(pageCurrent + 1)}
                aria-label="Next page"
                className={navBtnBase}
            >
                <ChevronRight size={14} />
            </button>

            <div className="inline-flex items-center gap-1.5 ml-2">
                <input
                    ref={pageGoNumberEl}
                    type="number"
                    placeholder="Go"
                    className={cn(
                        'h-9 w-16 px-2 rounded-md text-sm font-mono text-center',
                        'border border-border-subtle bg-bg-overlay text-fg',
                        'placeholder:text-fg-muted',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan'
                    )}
                />
                <button
                    type="button"
                    onClick={() => {
                        const goPage = parseInt(pageGoNumberEl.current.value);
                        if (goPage >= 1 && goPage <= pageCount && goPage !== pageCurrent) {
                            setPageCurrent(goPage);
                            pageGoNumberEl.current.value = '';
                        }
                    }}
                    className={navBtnBase}
                >
                    Go
                </button>
            </div>
        </nav>
    )
}
