'use client';

import { useState, useEffect, useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { CheckCircle2, Clock, AlertTriangle, Loader2, ExternalLink, Sparkles, RotateCw } from 'lucide-react';
import { formatUnits } from 'viem';

import { cn } from '@/lib/cn';
import WriteBtn from '@/launch/components/writeBtn';
import DrawStateBadge from '@/launch/components/DrawStateBadge';
import useScratchCardNFT from '@/launch/hooks/contracts/ScratchCardNFT';
import CardSvgImage from './CardSvgImage';

/**
 * Visualize the async draw state machine for a single sequenceNumber as a card
 * tile (matching WaitingCardCard / DrawnTicketCard so the Drawing filter reads as
 * a card grid, not a full-width banner). Aligned to EntropyConsumerBase (no refund
 * states):
 *   - 'requested'   : tx confirmed; waiting for Pyth callback
 *   - 'recoverable' : timed out or callback failed → manual reveal (gas only) then re-draw (new fee)
 *   - 'drawn'       : success — bonus + tickets minted (terminal)
 *   - 'unknown'     : transient race window between request flip and RequestFulfilled
 *
 * Recovery ordering hazard: manual reveal MUST be attempted before re-draw —
 * once retryRequest runs, the old sequence's request is deleted and a reveal on
 * it is silently swallowed. The two actions are mutually exclusive while a write
 * is in flight, and re-draw requires an explicit confirm.
 */
export default function DrawProgress({
    entry,
    onReveal,
    onRetry,
    onForget,
    busy,
    formatBonus,
    txExplorer,
}) {
    const t = useTranslations('ScratchCard');
    const rawStatus = entry?.status ?? 'unknown';
    const status = STATE_KEYS[rawStatus] ? rawStatus : 'unknown';
    const result = entry?.result ?? {};
    const [confirming, setConfirming] = useState(false);

    // The persisted draw entry carries only the card tokenId (no name), so fetch the
    // source card's name to render the same「name + #id」header as the waiting / drawn
    // cards. The card is burned at draw time but its Card struct persists → getCard OK.
    const cardName = useCardName(entry?.tokenId);

    if (process.env.NODE_ENV !== 'production' && rawStatus !== status && rawStatus !== 'unknown') {
        // eslint-disable-next-line no-console
        console.warn(`[DrawProgress] unrecognized entry.status="${rawStatus}", falling back to "unknown". Update STATE_KEYS / STATE_STYLES if the watcher added a new state.`);
    }

    const elapsed = useElapsed(entry?.requestedAt);
    const meta = STATE_STYLES[status] ?? STATE_STYLES.unknown;
    const stateKey = STATE_KEYS[status] ?? 'unknown';
    // Always pass {elapsed}; messages that don't use it just ignore the value. (The i18n
    // bundle keys the requested state as `pending.*`, so STATE_KEYS maps requested → pending.)
    const body = t(`drawProgress.${stateKey}.body`, { elapsed });

    const coinName = entry?.coinName || '';
    const decimals = entry?.decimals;
    const renderBonus = (bonusUnits) => {
        if (formatBonus) return formatBonus(BigInt(bonusUnits));
        if (decimals != null) return formatUnits(BigInt(bonusUnits), decimals);
        return bonusUnits.toString();
    };

    return (
        <div
            data-testid="drawing-card"
            data-token-id={entry?.tokenId != null ? String(entry.tokenId) : undefined}
            className={cn('rounded-lg border text-sm flex flex-col', meta.boxClass)}
        >
            {entry?.tokenId != null && (
                <div className="p-3 pb-2"><CardSvgImage tokenId={entry.tokenId} /></div>
            )}

            <div className={cn('px-4 pb-3 flex flex-col gap-2 flex-1', entry?.tokenId == null && 'pt-3')}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">
                            {cardName || t('explore.cardFallback', { tokenId: entry?.tokenId })}
                        </div>
                        <div className="text-[0.7rem] text-fg-muted font-mono">#{entry?.tokenId}</div>
                    </div>
                    <DrawStateBadge status={status} />
                </div>
                <div className="flex items-center gap-1.5 flex-wrap text-[0.7rem] text-fg-muted">
                    <span className="font-mono">{t('drawProgress.seq')} #{entry?.seq}</span>
                    {entry?.quantity != null && (
                        <>
                            <span>·</span>
                            <span>{t('drawProgress.qty')} {entry.quantity}</span>
                        </>
                    )}
                </div>
                <div className="text-xs text-fg-muted flex items-start gap-1.5">
                    <span className={cn('mt-0.5 shrink-0', meta.iconClass)}>
                        {status === 'requested' && <Loader2 size={14} className="animate-spin" />}
                        {status === 'drawn' && <CheckCircle2 size={14} />}
                        {status === 'recoverable' && <AlertTriangle size={14} />}
                        {status === 'unknown' && <Clock size={14} />}
                    </span>
                    <span>{body}</span>
                </div>
                {status === 'drawn' && result.bonus != null && (
                    <div className="text-sm mt-0.5">
                        {t('drawProgress.bonus')}{' '}
                        <span className="font-mono text-success">
                            {renderBonus(result.bonus)}{coinName ? ` ${coinName}` : ''}
                        </span>
                    </div>
                )}

            <div className="flex items-center gap-2 flex-wrap mt-auto pt-1">
                {status === 'recoverable' && (
                    <>
                        {onReveal && (
                            <WriteBtn action={() => onReveal(entry)} isLoading={busy} disabled={busy} variant="primary" size="sm">
                                <Sparkles size={13} className="mr-1" />
                                {t('common.manualReveal')}
                            </WriteBtn>
                        )}
                        {onRetry && !confirming && (
                            <button
                                type="button"
                                disabled={busy}
                                className="inline-flex items-center gap-1 text-xs text-warning hover:text-warning/80 underline disabled:opacity-50"
                                onClick={() => setConfirming(true)}
                            >
                                <RotateCw size={12} /> {t('common.reDraw')}
                            </button>
                        )}
                        {onRetry && confirming && (
                            <div className="flex items-center gap-2 flex-wrap text-xs">
                                <span className="text-warning">{t('common.confirmReveal')}</span>
                                <WriteBtn action={() => { setConfirming(false); onRetry(entry); }} isLoading={busy} disabled={busy} variant="secondary" size="sm">
                                    {t('common.reDraw')}
                                </WriteBtn>
                                <button type="button" className="text-fg-muted underline" onClick={() => setConfirming(false)}>
                                    {t('common.cancel')}
                                </button>
                            </div>
                        )}
                    </>
                )}
                {status === 'requested' && entry?.txHash && txExplorer && (
                    <a
                        href={txExplorer(entry.txHash)}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-center gap-1 text-xs text-fg-muted hover:text-fg-secondary"
                    >
                        {t('drawProgress.requestTx')} <ExternalLink size={11} />
                    </a>
                )}
                {(status === 'drawn' || status === 'unknown') && onForget && (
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
        </div>
    );
}

/**
 * Fetch the source Card's name for a burned draw entry (shared by the card tile and
 * the list-view table row). The entry carries only the card tokenId; the Card struct
 * persists after burn so getCard resolves. Returns '' until resolved (callers fall
 * back to a `card #id` label).
 */
export function useCardName(tokenId) {
    const { getCard } = useScratchCardNFT();
    const [cardName, setCardName] = useState('');
    useEffect(() => {
        if (tokenId == null) { setCardName(''); return undefined; }
        let alive = true;
        (async () => {
            try {
                const c = await getCard(tokenId);
                if (alive && c?.name) setCardName(c.name);
            } catch { /* leave fallback (card #id) */ }
        })();
        return () => { alive = false; };
        // getCard identity is unstable (hook return); key off tokenId only.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tokenId]);
    return cardName;
}

/** Map watcher status → ScratchCard.drawProgress.* JSON sub-key.
 *  'requested' has no own message bundle — it reuses 'pending.*' ("Awaiting Pyth callback"). */
export const STATE_KEYS = {
    'requested':   'pending',
    'drawn':       'drawn',
    'recoverable': 'recoverable',
    'unknown':     'unknown',
};

export const STATE_STYLES = {
    'requested':   { boxClass: 'border-accent-cyan/30 bg-accent-cyan/5', iconClass: 'text-accent-cyan' },
    'drawn':       { boxClass: 'border-success/40 bg-success/5',         iconClass: 'text-success' },
    'recoverable': { boxClass: 'border-danger/40 bg-danger/5',           iconClass: 'text-danger' },
    'unknown':     { boxClass: 'border-border-subtle bg-bg-overlay/40',  iconClass: 'text-fg-muted' },
};

// Module-scoped 1-Hz tick shared by every DrawProgress instance.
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

export function useElapsed(requestedAtSec) {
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
