'use client';

import { Layers } from 'lucide-react';

import CollectionView, { DEFAULT_GRID } from '@/launch/components/collection/CollectionView';
import DrawProgress from './DrawProgress';
import PendingDrawTable from './PendingDrawTable';

/**
 * Render in-flight / recently terminal draw requests for the current (chainId,
 * account) — each entry is a DrawProgress tile, matching the waiting / drawn
 * filters. Supports a grid ↔ list view toggle and client-side pagination (20/page)
 * via the shared CollectionView. Empty state hidden when the list is empty unless
 * `showEmpty` is set.
 *
 * Bonus formatting is per-entry (DrawProgress reads `entry.decimals` /
 * `entry.coinName` snapshotted at request time). The optional `formatBonus`
 * override is for non-token-unit displays (rare).
 *
 * @param {object} props
 * @param {Array} props.entries - shaped output from useDrawWatcher.watched
 * @param {(entry: object) => Promise<any>} props.onReveal - manual reveal recovery (recoverable)
 * @param {(entry: object) => Promise<any>} props.onRetry - retryRequest (recoverable, after confirm)
 * @param {(seq: string) => void} props.onForget
 * @param {boolean} [props.busy]
 * @param {(amt: bigint) => string} [props.formatBonus] - override per-entry decimals
 * @param {(hash: string) => string} [props.txExplorer]
 * @param {boolean} [props.showEmpty]
 * @param {'grid'|'list'} [props.view]
 * @param {*} [props.resetKey] - reset pagination to page 1 when this changes
 */
export default function PendingDrawList({
    entries,
    onReveal,
    onRetry,
    onForget,
    busy,
    formatBonus,
    txExplorer,
    showEmpty = false,
    view = 'grid',
    resetKey,
}) {
    if (!entries || entries.length === 0) {
        if (!showEmpty) return null;
        return (
            <div className="py-6 text-center">
                <Layers className="mx-auto mb-2 text-fg-muted" size={24} />
                <p className="text-sm text-fg-muted">No pending draws.</p>
            </div>
        );
    }

    return (
        <CollectionView
            items={entries}
            view={view}
            resetKey={resetKey}
            gridClassName={DEFAULT_GRID}
            keyOf={(e) => String(e.seq)}
            renderGridItem={(e) => (
                <DrawProgress
                    entry={e}
                    onReveal={onReveal}
                    onRetry={onRetry}
                    onForget={onForget}
                    busy={busy}
                    formatBonus={formatBonus}
                    txExplorer={txExplorer}
                />
            )}
            renderList={(pageEntries) => (
                <PendingDrawTable
                    rows={pageEntries}
                    onReveal={onReveal}
                    onRetry={onRetry}
                    onForget={onForget}
                    busy={busy}
                    formatBonus={formatBonus}
                    txExplorer={txExplorer}
                />
            )}
        />
    );
}
