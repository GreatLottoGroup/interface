'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { CheckCircle2, Clock, AlertTriangle, Loader2, ExternalLink, Sparkles, RotateCw } from 'lucide-react';
import { formatUnits } from 'viem';

import { cn } from '@/lib/cn';
import WriteBtn from '@/launch/components/writeBtn';
import DrawStateBadge from '@/launch/components/DrawStateBadge';
import CardSvgImage from './CardSvgImage';
import { useCardName, useElapsed, STATE_KEYS, STATE_STYLES } from './DrawProgress';

/**
 * LIST view of the `drawing` filter: a real table (matching the buy-card ListTable
 * look) with a leading Card NFT thumbnail column. Each row is a compact projection
 * of DrawProgress — same status → i18n mapping, same elapsed timer, and the SAME
 * onReveal / onRetry / onForget handlers (identical recovery semantics). The grid
 * view keeps the full DrawProgress card tile.
 */
export default function PendingDrawTable({ rows, onReveal, onRetry, onForget, busy, formatBonus, txExplorer }) {
    const t = useTranslations('ScratchCard');
    return (
        <div className="overflow-x-auto rounded-md border border-border-subtle">
            <table className="min-w-full text-sm">
                <thead>
                    <tr className="text-xs uppercase tracking-wider text-fg-muted bg-bg-overlay/40">
                        <th className="text-left px-3 py-2 font-medium">{t('explore.headerCard')}</th>
                        <th className="text-left px-3 py-2 font-medium">{t('mine.tableProgress')}</th>
                        <th className="text-right px-3 py-2 font-medium">{t('mine.tableActions')}</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((entry) => (
                        <PendingDrawTableRow
                            key={String(entry.seq)}
                            t={t}
                            entry={entry}
                            onReveal={onReveal}
                            onRetry={onRetry}
                            onForget={onForget}
                            busy={busy}
                            formatBonus={formatBonus}
                            txExplorer={txExplorer}
                        />
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function PendingDrawTableRow({ t, entry, onReveal, onRetry, onForget, busy, formatBonus, txExplorer }) {
    const rawStatus = entry?.status ?? 'unknown';
    const status = STATE_KEYS[rawStatus] ? rawStatus : 'unknown';
    const result = entry?.result ?? {};
    const [confirming, setConfirming] = useState(false);

    const cardName = useCardName(entry?.tokenId);
    const elapsed = useElapsed(entry?.requestedAt);
    const meta = STATE_STYLES[status] ?? STATE_STYLES.unknown;
    const stateKey = STATE_KEYS[status] ?? 'unknown';
    const body = t(`drawProgress.${stateKey}.body`, { elapsed });

    const coinName = entry?.coinName || '';
    const decimals = entry?.decimals;
    const renderBonus = (bonusUnits) => {
        if (formatBonus) return formatBonus(BigInt(bonusUnits));
        if (decimals != null) return formatUnits(BigInt(bonusUnits), decimals);
        return bonusUnits.toString();
    };

    return (
        <tr
            data-testid="drawing-card"
            data-token-id={entry?.tokenId != null ? String(entry.tokenId) : undefined}
            className="border-t border-border-subtle/60 hover:bg-white/[0.02]"
        >
            <td className="px-3 py-2">
                <div className="flex items-center gap-3">
                    {entry?.tokenId != null && (
                        <div className="w-16 shrink-0"><CardSvgImage tokenId={entry.tokenId} /></div>
                    )}
                    <div className="min-w-0">
                        <div className="font-medium truncate max-w-[12rem]">{cardName || t('explore.cardFallback', { tokenId: entry?.tokenId })}</div>
                        <div className="text-[0.7rem] text-fg-muted font-mono">
                            #{entry?.tokenId} · {t('drawProgress.seq')} #{entry?.seq}
                            {entry?.quantity != null && <> · {t('drawProgress.qty')} {entry.quantity}</>}
                        </div>
                    </div>
                </div>
            </td>
            <td className="px-3 py-2">
                <div className="flex flex-col gap-1">
                    <DrawStateBadge status={status} />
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
                        <div className="text-xs">
                            {t('drawProgress.bonus')}{' '}
                            <span className="font-mono text-success">
                                {renderBonus(result.bonus)}{coinName ? ` ${coinName}` : ''}
                            </span>
                        </div>
                    )}
                </div>
            </td>
            <td className="px-3 py-2">
                <div className="flex items-center justify-end gap-2 flex-wrap">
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
            </td>
        </tr>
    );
}
