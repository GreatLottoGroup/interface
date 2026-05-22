'use client';

import { useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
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
    const t = useTranslations('ScratchCard');
    const rawStatus = entry?.status ?? 'unknown';
    const status = STATE_KEYS[rawStatus] ? rawStatus : 'unknown';
    const result = entry?.result ?? {};

    // M8: dev-warn when watcher emits a status DrawProgress doesn't know
    // about — silent fallback to 'unknown' otherwise hides state-machine
    // drift between useDrawWatcher and DrawProgress.
    if (process.env.NODE_ENV !== 'production' && rawStatus !== status && rawStatus !== 'unknown') {
        // eslint-disable-next-line no-console
        console.warn(`[DrawProgress] unrecognized entry.status="${rawStatus}", falling back to "unknown". Update STATE_KEYS / STATE_STYLES if the watcher added a new state.`);
    }

    const elapsed = useElapsed(entry?.requestedAt);
    const meta = STATE_STYLES[status] ?? STATE_STYLES.unknown;
    const stateKey = STATE_KEYS[status] ?? 'unknown';
    const title = t(`drawProgress.${stateKey}.title`);
    const body = stateKey === 'pending'
        ? t('drawProgress.pending.body', { elapsed })
        : t(`drawProgress.${stateKey}.body`);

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
                        <span className={cn('font-semibold', meta.titleClass)}>{title}</span>
                        <span className="text-[0.7rem] text-fg-muted font-mono">{t('drawProgress.seq')} #{entry?.seq}</span>
                        <span className="text-[0.7rem] text-fg-muted">·</span>
                        <span className="text-[0.7rem] text-fg-muted font-mono">{t('drawProgress.card')} #{entry?.tokenId}</span>
                        {entry?.quantity != null && (
                            <>
                                <span className="text-[0.7rem] text-fg-muted">·</span>
                                <span className="text-[0.7rem] text-fg-muted">{t('drawProgress.qty')} {entry.quantity}</span>
                            </>
                        )}
                    </div>
                    <div className="text-xs text-fg-muted mt-1">{body}</div>
                    {status === 'drawn' && result.bonus != null && (
                        <div className="text-sm mt-1.5">
                            {t('drawProgress.bonus')}{' '}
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
                        {t('common.claimTimeoutRefund')}
                    </WriteBtn>
                )}
                {status === 'failed-claimable' && onClaimFailed && (
                    <WriteBtn action={() => onClaimFailed(entry.seq)} isLoading={busy} variant="secondary" size="sm">
                        {t('common.claimFailedRefund')}
                    </WriteBtn>
                )}
                {status === 'pending' && entry?.txHash && txExplorer && (
                    <a
                        href={txExplorer(entry.txHash)}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-center gap-1 text-xs text-fg-muted hover:text-fg-secondary"
                    >
                        {t('drawProgress.requestTx')} <ExternalLink size={11} />
                    </a>
                )}
                {(status === 'drawn' || status === 'timed-out-claimed' || status === 'failed-claimed') && onForget && (
                    <button
                        type="button"
                        className="text-xs text-fg-muted hover:text-fg-secondary underline"
                        onClick={() => onForget(entry.seq)}
                    >
                        {t('common.dismiss')}
                    </button>
                )}
            </div>
        </div>
    );
}

/** Map watcher status → ScratchCard.drawProgress.* JSON sub-key (camelCase). */
const STATE_KEYS = {
    'pending':             'pending',
    'drawn':               'drawn',
    'failed-claimable':    'failedClaimable',
    'timed-out-claimable': 'timedOutClaimable',
    'timed-out-claimed':   'timedOutClaimed',
    'failed-claimed':      'failedClaimed',
    'unknown':             'unknown',
};

/** Visual styling per state — kept separate from text so translators don't see classNames. */
const STATE_STYLES = {
    'pending':             { boxClass: 'border-accent-cyan/30 bg-accent-cyan/5', iconClass: 'text-accent-cyan', titleClass: 'text-fg' },
    'drawn':               { boxClass: 'border-success/40 bg-success/5',         iconClass: 'text-success',     titleClass: 'text-success' },
    'failed-claimable':    { boxClass: 'border-danger/40 bg-danger/5',           iconClass: 'text-danger',      titleClass: 'text-danger' },
    'timed-out-claimable': { boxClass: 'border-warning/40 bg-warning/5',         iconClass: 'text-warning',     titleClass: 'text-warning' },
    'timed-out-claimed':   { boxClass: 'border-fg-muted/30 bg-bg-overlay/40',    iconClass: 'text-fg-muted',    titleClass: 'text-fg-muted' },
    'failed-claimed':      { boxClass: 'border-fg-muted/30 bg-bg-overlay/40',    iconClass: 'text-fg-muted',    titleClass: 'text-fg-muted' },
    'unknown':             { boxClass: 'border-border-subtle bg-bg-overlay/40',  iconClass: 'text-fg-muted',    titleClass: 'text-fg-secondary' },
};

/**
 * Module-scoped 1-Hz tick shared by every DrawProgress instance.
 * m12 fix: previously each instance ran its own setInterval. With a list of
 * 50 in-flight draws that's 50 intervals; now there's exactly one, and all
 * instances re-render in lock-step.
 */
const tickSubscribers = new Set();
let tickInterval = null;
let tickNow = Math.floor(Date.now() / 1000);

function subscribeToTick(cb) {
    tickSubscribers.add(cb);
    if (tickSubscribers.size === 1 && typeof window !== 'undefined') {
        tickInterval = setInterval(() => {
            tickNow = Math.floor(Date.now() / 1000);
            for (const sub of tickSubscribers) sub();
        }, 1000);
    }
    return () => {
        tickSubscribers.delete(cb);
        if (tickSubscribers.size === 0 && tickInterval !== null) {
            clearInterval(tickInterval);
            tickInterval = null;
        }
    };
}

function useElapsed(requestedAtSec) {
    const now = useSyncExternalStore(
        subscribeToTick,
        () => tickNow,
        () => Math.floor(Date.now() / 1000),
    );
    if (!requestedAtSec) return '0s';
    const d = Math.max(0, now - Number(requestedAtSec));
    if (d < 60) return `${d}s`;
    if (d < 3600) return `${Math.floor(d / 60)}m ${d % 60}s`;
    const h = Math.floor(d / 3600);
    const m = Math.floor((d % 3600) / 60);
    return `${h}h ${m}m`;
}
