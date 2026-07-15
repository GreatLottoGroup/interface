'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Sparkles, RotateCw } from 'lucide-react';

import WriteBtn from '@/launch/components/writeBtn';
import DrawStatusBody from '@/launch/components/DrawStatusBody';

/**
 * Shared per-state action area for a lottery ticket, extracted so both the grid
 * <TicketCard> and the list <TicketTable> render the exact same buttons + handlers
 * (requestDraw / reveal / retry / claimDebt) with the same data-testids. The
 * two-step redraw confirm state lives here, local to the action block.
 *
 * The in-flight (drawing, non-recoverable) readout reuses <DrawStatusBody> — the SAME
 * block the scratchcard DrawProgress tile renders (elapsed timer, Pyth-Entropy waiting
 * copy, seq #, request-tx link, "finalizing" state) — so both products read identically.
 * All action handlers are passed through from tickets.jsx unchanged.
 */
export default function TicketActions({
    coarse, fine, watchEntry, tokenId, debtBig = 0n, busy, txExplorer, fullWidth = false,
    onRequestDraw, onReveal, onRetry, onClaimDebt, className,
}) {
    const t = useTranslations('Lottery.myTickets');
    const [confirming, setConfirming] = useState(false);

    return (
        <div className={className ?? 'flex items-center gap-2 flex-wrap mt-auto'}>
            {coarse === 'pending' && (
                <WriteBtn
                    dataTestId="ticket-action-draw"
                    action={() => onRequestDraw(tokenId)}
                    isLoading={busy}
                    disabled={busy}
                    variant="primary"
                    size="sm"
                    className={fullWidth ? 'w-full' : undefined}
                >
                    <Sparkles size={13} className="mr-1" /> {t('requestDraw')}
                </WriteBtn>
            )}

            {coarse === 'drawing' && fine !== 'recoverable' && (
                <DrawStatusBody
                    status={fine === 'settling' ? 'settling' : 'requested'}
                    seq={watchEntry?.seq}
                    requestedAt={watchEntry?.requestedAt}
                    txHash={watchEntry?.txHash}
                    getBody={(st, elapsed) => (st === 'settling' ? t('finalizing') : t('waitingRandom', { elapsed }))}
                    labels={{ seq: t('seq'), requestTx: t('requestTx') }}
                    txExplorer={txExplorer}
                />
            )}

            {coarse === 'drawing' && fine === 'recoverable' && watchEntry && (
                <>
                    <WriteBtn
                        dataTestId="ticket-action-reveal"
                        action={() => onReveal(watchEntry)}
                        isLoading={busy}
                        disabled={busy}
                        variant="primary"
                        size="sm"
                    >
                        <Sparkles size={13} className="mr-1" /> {t('manualReveal')}
                    </WriteBtn>
                    {!confirming && (
                        <button
                            type="button"
                            data-testid="ticket-action-retry"
                            disabled={busy}
                            className="inline-flex items-center gap-1 text-xs text-warning hover:text-warning/80 underline disabled:opacity-50"
                            onClick={() => setConfirming(true)}
                        >
                            <RotateCw size={12} /> {t('redraw')}
                        </button>
                    )}
                    {confirming && (
                        <span className="inline-flex items-center gap-2 text-xs flex-wrap">
                            <span className="text-warning">{t('redrawConfirmHint')}</span>
                            <WriteBtn
                                dataTestId="ticket-action-retry-confirm"
                                action={() => { setConfirming(false); onRetry(watchEntry); }}
                                isLoading={busy}
                                disabled={busy}
                                variant="secondary"
                                size="sm"
                            >
                                {t('redrawConfirm')}
                            </WriteBtn>
                            <button type="button" className="text-fg-muted underline" onClick={() => setConfirming(false)}>{t('cancel')}</button>
                        </span>
                    )}
                </>
            )}

            {coarse === 'drawn' && debtBig > 0n && (
                <WriteBtn
                    dataTestId="ticket-action-claim-debt"
                    action={() => onClaimDebt(tokenId)}
                    isLoading={busy}
                    disabled={busy}
                    variant="primary"
                    size="sm"
                >
                    {t('claimDebt')}
                </WriteBtn>
            )}
        </div>
    );
}
