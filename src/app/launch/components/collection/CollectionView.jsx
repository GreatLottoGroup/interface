'use client';

import { Fragment } from 'react';

import Pager from './Pager';
import { usePagedItems } from './pagination';

export const DEFAULT_GRID = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3';

export default function CollectionView({
    items,
    view,
    pageSize = 20,
    resetKey,
    gridClassName,
    listClassName,
    renderGridItem,
    renderListRow,
    renderList,
    keyOf,
}) {
    const { page, setPage, pageItems, pageCount } = usePagedItems(items, pageSize, resetKey);

    // List view has two modes:
    //  - renderList(pageItems): full-list renderer — use for a <table> that needs a
    //    single shared <thead> plus mapped <tbody> rows (per-row wrapping can't express it).
    //  - renderListRow(item): per-row renderer wrapped in a flex column (card-like rows).
    let body;
    if (view === 'grid') {
        body = (
            <div className={gridClassName || DEFAULT_GRID}>
                {pageItems.map((it, i) => (
                    <Fragment key={keyOf ? keyOf(it) ?? i : i}>{renderGridItem(it, i)}</Fragment>
                ))}
            </div>
        );
    } else if (renderList) {
        body = renderList(pageItems);
    } else {
        body = (
            <div className={listClassName || 'flex flex-col gap-2'}>
                {pageItems.map((it, i) => (
                    <Fragment key={keyOf ? keyOf(it) ?? i : i}>{renderListRow(it, i)}</Fragment>
                ))}
            </div>
        );
    }

    return (
        <>
            {body}
            <Pager page={page} pageCount={pageCount} setPage={setPage} />
        </>
    );
}
