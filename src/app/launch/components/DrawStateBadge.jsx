'use client';

import { cn } from '@/lib/cn';

/**
 * Product-agnostic badge for the async-draw state machine. Renders one of the
 * EntropyConsumerBase-aligned statuses produced by useDrawWatcher:
 *   - 'requested'   : in flight, waiting for Pyth callback
 *   - 'recoverable' : timed out or callback failed → manual reveal / retry
 *   - 'drawn'       : fulfilled
 *   - 'unknown'     : transient race window
 *
 * i18n-agnostic: pass a `labels` map (e.g. translated strings) to override the
 * built-in fallback labels. No product namespace coupling lives here.
 */
const STATUS_STYLES = {
    requested:   'bg-warning/15 text-warning border-warning/30',
    recoverable: 'bg-danger/15 text-danger border-danger/30',
    drawn:       'bg-success/15 text-success border-success/30',
    unknown:     'bg-fg-muted/15 text-fg-muted border-fg-muted/30',
};

const DOT_STYLES = {
    requested:   'bg-warning animate-pulse',
    recoverable: 'bg-danger',
    drawn:       'bg-success',
    unknown:     'bg-fg-muted',
};

const DEFAULT_LABELS = {
    requested: 'Requested',
    recoverable: 'Action needed',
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
