'use client';

import { CheckCircle2, Clock, AlertTriangle, Loader2, ExternalLink } from 'lucide-react';

import { cn } from '@/lib/cn';
import { useElapsed } from '@/launch/hooks/useElapsed';

/**
 * Product-agnostic "draw status readout" — the seq/qty meta line + a state icon +
 * the state message (with a live elapsed timer) + an optional request-tx link. This
 * is the block shared by the scratchcard DrawProgress card tile and the lottery
 * ticket's in-flight area, so both read identically without sharing the whole card.
 *
 * i18n-agnostic (mirrors DrawStateBadge's `labels` pattern): the caller resolves the
 * message via `getBody(status, elapsed)` against its OWN namespace, and passes the
 * short `labels` ({ seq, qty, requestTx }). No product namespace coupling lives here.
 *
 * It renders only the READOUT — recovery actions (manual reveal / re-draw) stay with
 * the product, since their placement/labels differ; here we only surface the
 * request-tx link for the `requested` state (matching the tile footer).
 */
const ICON_COLOR = {
    requested:   'text-accent-cyan',
    settling:    'text-accent-cyan',
    drawn:       'text-success',
    recoverable: 'text-danger',
    unknown:     'text-fg-muted',
};

function StatusIcon({ status }) {
    if (status === 'requested' || status === 'settling') return <Loader2 size={14} className="animate-spin" />;
    if (status === 'drawn') return <CheckCircle2 size={14} />;
    if (status === 'recoverable') return <AlertTriangle size={14} />;
    return <Clock size={14} />;
}

export default function DrawStatusBody({
    status = 'unknown',
    seq,
    quantity,
    requestedAt,
    txHash,
    getBody,
    labels = {},
    txExplorer,
    className,
}) {
    const elapsed = useElapsed(requestedAt);
    const body = getBody ? getBody(status, elapsed) : '';
    const iconColor = ICON_COLOR[status] ?? ICON_COLOR.unknown;

    return (
        <div className={cn('flex flex-col gap-2', className)}>
            {seq != null && (
                <div className="flex items-center gap-1.5 flex-wrap text-[0.7rem] text-fg-muted font-mono">
                    <span>{labels.seq} #{seq}</span>
                    {quantity != null && (
                        <>
                            <span>·</span>
                            <span>{labels.qty} {quantity}</span>
                        </>
                    )}
                </div>
            )}
            <div className="text-xs text-fg-muted flex items-start gap-1.5">
                <span className={cn('mt-0.5 shrink-0', iconColor)}>
                    <StatusIcon status={status} />
                </span>
                <span>{body}</span>
            </div>
            {status === 'requested' && txHash && txExplorer && (
                <a
                    href={txExplorer(txHash)}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1 text-xs text-fg-muted hover:text-fg-secondary w-fit"
                >
                    {labels.requestTx} <ExternalLink size={11} />
                </a>
            )}
        </div>
    );
}
