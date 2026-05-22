'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, AlertTriangle, XCircle, Loader2, ExternalLink } from 'lucide-react';
import { formatUnits } from 'viem';

import { cn } from '@/lib/cn';
import WriteBtn from '@/launch/components/writeBtn';

/**
 * Visualize the async draw state machine for a single sequenceNumber.
 *
 * States from useDrawWatcher (`status` field):
 *   - 'pending'             : tx confirmed; waiting for Pyth callback
 *   - 'failed-claimable'    : Pyth callbackStatus == CALLBACK_FAILED, refund available
 *   - 'timed-out-claimable' : past entropyTimeout; claimTimedOutDraw available
 *   - 'timed-out-claimed'   : timeout refund already claimed (terminal)
 *   - 'failed-claimed'      : failure refund already claimed (terminal)
 *   - 'drawn'               : success — bonus + tickets minted (terminal)
 *   - 'unknown'             : transient race window between pendingDraw flip and event
 *
 * Bonus formatting uses the entry-local `decimals` / `coinName` snapshot taken
 * at request time (see `persistPendingFromReceipt` in lib/drawReceipt.js). The
 * caller can override with `formatBonus` for non-token displays.
 */
export default function DrawProgress({
    entry,
    onClaimTimedOut,
    onClaimFailed,
    onForget,
    busy,
    formatBonus,
    txExplorer,
}) {
    const status = entry?.status ?? 'unknown';
    const result = entry?.result ?? {};

    const elapsed = useElapsed(entry?.requestedAt);
    const meta = STATE_META[status] ?? STATE_META.unknown;
    const coinName = entry?.coinName || '';
    const decimals = entry?.decimals;
    const renderBonus = (bonusUnits) => {
        if (formatBonus) return formatBonus(BigInt(bonusUnits));
        if (decimals != null) return formatUnits(BigInt(bonusUnits), decimals);
        return bonusUnits.toString();
    };

    return (
        <div className={cn(
            'rounded-md border p-3 flex flex-col gap-2 text-sm',
            meta.boxClass,
        )}>
            <div className="flex items-start gap-3 flex-wrap">
                <span className={cn('mt-0.5', meta.iconClass)}>
                    {status === 'pending' && <Loader2 size={16} className="animate-spin" />}
                    {status === 'drawn' && <CheckCircle2 size={16} />}
                    {status === 'failed-claimable' && <AlertTriangle size={16} />}
                    {status === 'timed-out-claimable' && <AlertTriangle size={16} />}
                    {status === 'timed-out-claimed' && <XCircle size={16} />}
                    {status === 'failed-claimed' && <XCircle size={16} />}
                    {status === 'unknown' && <Clock size={16} />}
                </span>
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                        <span className={cn('font-semibold', meta.titleClass)}>{meta.title}</span>
                        <span className="text-[0.7rem] text-fg-muted font-mono">seq #{entry?.seq}</span>
                        <span className="text-[0.7rem] text-fg-muted">·</span>
                        <span className="text-[0.7rem] text-fg-muted font-mono">card #{entry?.tokenId}</span>
                        {entry?.quantity != null && (
                            <>
                                <span className="text-[0.7rem] text-fg-muted">·</span>
                                <span className="text-[0.7rem] text-fg-muted">qty {entry.quantity}</span>
                            </>
                        )}
                    </div>
                    <div className="text-xs text-fg-muted mt-1">{meta.body(elapsed)}</div>
                    {status === 'drawn' && result.bonus != null && (
                        <div className="text-sm mt-1.5">
                            Bonus:{' '}
                            <span className="font-mono text-success">
                                {renderBonus(result.bonus)}
                                {coinName ? ` ${coinName}` : ''}
                            </span>
                        </div>
                    )}
                </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
                {status === 'timed-out-claimable' && onClaimTimedOut && (
                    <WriteBtn action={() => onClaimTimedOut(entry.seq)} isLoading={busy} variant="secondary" size="sm">
                        Claim timeout refund
                    </WriteBtn>
                )}
                {status === 'failed-claimable' && onClaimFailed && (
                    <WriteBtn action={() => onClaimFailed(entry.seq)} isLoading={busy} variant="secondary" size="sm">
                        Claim failed refund
                    </WriteBtn>
                )}
                {status === 'pending' && entry?.txHash && txExplorer && (
                    <a
                        href={txExplorer(entry.txHash)}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-center gap-1 text-xs text-fg-muted hover:text-fg-secondary"
                    >
                        request tx <ExternalLink size={11} />
                    </a>
                )}
                {(status === 'drawn' || status === 'timed-out-claimed' || status === 'failed-claimed') && onForget && (
                    <button
                        type="button"
                        className="text-xs text-fg-muted hover:text-fg-secondary underline"
                        onClick={() => onForget(entry.seq)}
                    >
                        dismiss
                    </button>
                )}
            </div>
        </div>
    );
}

const STATE_META = {
    pending: {
        title: 'Awaiting Pyth callback',
        boxClass:   'border-accent-cyan/30 bg-accent-cyan/5',
        iconClass:  'text-accent-cyan',
        titleClass: 'text-fg',
        body: (elapsed) => `Tx confirmed. Pyth Entropy is generating randomness… (~10–30s typical, ${elapsed} elapsed)`,
    },
    drawn: {
        title: 'Drawn',
        boxClass:   'border-success/40 bg-success/5',
        iconClass:  'text-success',
        titleClass: 'text-success',
        body: () => 'Callback received and tickets minted.',
    },
    'failed-claimable': {
        title: 'Pyth callback failed',
        boxClass:   'border-danger/40 bg-danger/5',
        iconClass:  'text-danger',
        titleClass: 'text-danger',
        body: () => 'Pyth Entropy reported the callback failed (likely OOG). Claim a refund of the card price (entropy fee is not refundable).',
    },
    'timed-out-claimable': {
        title: 'Timed out',
        boxClass:   'border-warning/40 bg-warning/5',
        iconClass:  'text-warning',
        titleClass: 'text-warning',
        body: () => 'No callback within entropyTimeout. Claim a refund of the card price (entropy fee is not refundable).',
    },
    'timed-out-claimed': {
        title: 'Timed out · claimed',
        boxClass:   'border-fg-muted/30 bg-bg-overlay/40',
        iconClass:  'text-fg-muted',
        titleClass: 'text-fg-muted',
        body: () => 'Refund already settled.',
    },
    'failed-claimed': {
        title: 'Callback failed · claimed',
        boxClass:   'border-fg-muted/30 bg-bg-overlay/40',
        iconClass:  'text-fg-muted',
        titleClass: 'text-fg-muted',
        body: () => 'Refund already settled. Pyth callback was reported as failed.',
    },
    unknown: {
        title: 'Working…',
        boxClass:   'border-border-subtle bg-bg-overlay/40',
        iconClass:  'text-fg-muted',
        titleClass: 'text-fg-secondary',
        body: () => 'Resolving terminal state. If this persists, try claim-failed; the contract reverts if the callback was actually successful.',
    },
};

function useElapsed(requestedAtSec) {
    const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
    useEffect(() => {
        const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
        return () => clearInterval(id);
    }, []);
    if (!requestedAtSec) return '0s';
    const d = Math.max(0, now - Number(requestedAtSec));
    if (d < 60) return `${d}s`;
    if (d < 3600) return `${Math.floor(d / 60)}m ${d % 60}s`;
    const h = Math.floor(d / 3600);
    const m = Math.floor((d % 3600) / 60);
    return `${h}h ${m}m`;
}
