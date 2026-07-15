'use client';

import { cn } from '@/lib/cn';

/**
 * Product-agnostic badge for the async-draw state machine. Renders one of the
 * EntropyConsumerBase-aligned fine statuses produced by useDrawWatcher, plus the
 * two coarse states used by ticket-list pages:
 *   - 'pending'     : coarse — bought, not yet requested (待开奖)
 *   - 'drawing'     : coarse — in flight (开奖中)
 *   - 'requested'   : fine — in flight, waiting for Pyth callback
 *   - 'recoverable' : fine — timed out or callback failed → manual reveal / retry
 *   - 'settling'    : fine — callback fired, minting/finalizing (request gone on-chain)
 *   - 'drawn'       : fulfilled (已开奖)
 *   - 'unknown'     : pre-classify / read-error fallback
 *
 * i18n-agnostic: pass a `labels` map (e.g. translated strings) to override the
 * built-in fallback labels. `labels` is OPTIONAL — consumers that render without
 * it (e.g. scratchcard DrawProgress) keep the English DEFAULT_LABELS. No product
 * namespace coupling lives here.
 */
const STATUS_STYLES = {
    pending:     'bg-accent-cyan/15 text-accent-cyan border-accent-cyan/30',
    drawing:     'bg-warning/15 text-warning border-warning/30',
    requested:   'bg-warning/15 text-warning border-warning/30',
    recoverable: 'bg-danger/15 text-danger border-danger/30',
    settling:    'bg-accent-cyan/15 text-accent-cyan border-accent-cyan/30',
    drawn:       'bg-success/15 text-success border-success/30',
    unknown:     'bg-fg-muted/15 text-fg-muted border-fg-muted/30',
};

const DOT_STYLES = {
    pending:     'bg-accent-cyan',
    drawing:     'bg-warning animate-pulse',
    requested:   'bg-warning animate-pulse',
    recoverable: 'bg-danger',
    settling:    'bg-accent-cyan animate-pulse',
    drawn:       'bg-success',
    unknown:     'bg-fg-muted',
};

const DEFAULT_LABELS = {
    pending: 'Pending',
    drawing: 'Drawing',
    requested: 'Requested',
    recoverable: 'Action needed',
    settling: 'Finalizing',
    drawn: 'Drawn',
    unknown: '—',
};

export default function DrawStateBadge({ status, labels, className }) {
    const s = STATUS_STYLES[status] ? status : 'unknown';
    const label = (labels && labels[s]) ?? DEFAULT_LABELS[s];
    return (
        <span className={cn(
            'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border',
            'text-[0.7rem] font-mono uppercase tracking-wider',
            STATUS_STYLES[s],
            className,
        )}>
            <span className={cn('h-1.5 w-1.5 rounded-full', DOT_STYLES[s])} />
            {label}
        </span>
    );
}
