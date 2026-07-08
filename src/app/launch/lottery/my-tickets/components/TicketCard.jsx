'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { formatUnits } from 'viem';
import { Loader2, Sparkles, RotateCw } from 'lucide-react';

import { cn } from '@/lib/cn';
import NftSvgImage from '@/launch/components/NftSvgImage';
import DrawStateBadge from '@/launch/components/DrawStateBadge';
import WriteBtn from '@/launch/components/writeBtn';
import { Ball } from '@/launch/components/balls';

import { deriveTicketStatus, toBig } from '../lib/ticketStatus';

const GLC_DECIMALS = 18;
// Lottery award/debt fields are stored in wei (18 dec); whole-GLC tiers → integer string.
const fmtGlc = (x) => `${formatUnits(BigInt(x ?? 0), GLC_DECIMALS)} GLC`;

/**
 * One lottery ticket rendered as an NFT card: on-chain SVG (click-to-enlarge),
 * coarse status badge, drawn winnings + debt, and the per-state action area.
 * Status is derived from drawState + the tokenId-matched watcher entry (double-lag-safe).
 */
export default function TicketCard({
    ticket, src, watchEntry, debt = 0n, feeStr, busy,
    onRequestDraw, onReveal, onRetry, onClaimDebt,
}) {
    const t = useTranslations('Lottery.myTickets');
    const [confirming, setConfirming] = useState(false);

    const tokenId = ticket.tokenId;
    const idStr = tokenId?.toString?.() ?? String(tokenId);
    const { coarse, fine } = deriveTicketStatus(ticket, watchEntry, debt);

    const statusLabels = {
        pending: t('statusPending'),
        drawing: t('statusDrawing'),
        drawn: t('statusDrawn'),
        recoverable: t('statusRecoverable'),
    };

    const normalAward = toBig(ticket.normalAward);
    const topBonus = toBig(ticket.topBonusAmount);
    const debtBig = toBig(debt);
    const drawNums = Array.from(ticket.drawNumber ?? []).map((n) => Number(n));
    const frontNums = drawNums.slice(0, 6);
    const backNum = drawNums[6];
    const isWin = normalAward > 0n || topBonus > 0n;

    return (
        <div
            data-testid="ticket-card"
            data-token-id={idStr}
            className={cn(
                'rounded-lg border p-3 flex flex-col gap-3',
                isWin && coarse === 'drawn'
                    ? 'border-success/40 bg-success/5'
                    : 'border-border-subtle bg-bg-overlay/30',
            )}
        >
            <NftSvgImage src={src ?? null} alt={t('nftAlt', { tokenId: idStr })} />

            <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-sm text-fg">#{idStr}</span>
                <span data-testid="ticket-status"><DrawStateBadge status={coarse} labels={statusLabels} /></span>
                {fine === 'recoverable' && <DrawStateBadge status="recoverable" labels={statusLabels} />}
                <span className="text-[0.7rem] text-fg-muted">{t('multiple', { n: Number(ticket.multiple ?? 1) })}</span>
                <span className="text-[0.7rem] text-fg-muted">{t('count', { n: Number(ticket.count ?? 0) })}</span>
            </div>

            {coarse === 'drawn' && (
                <div className="flex flex-col gap-2">
                    <div>
                        <div className="text-[0.7rem] uppercase tracking-wider text-fg-muted mb-1">{t('drawnNumbers')}</div>
                        <div data-testid="ticket-drawn-numbers" className="flex flex-wrap items-center">
                            {frontNums.map((n, i) => <Ball key={`f${i}`} number={n} type="blue" testid="drawn-ball" />)}
                            {backNum != null && <Ball key="b" number={backNum} type="red" testid="drawn-ball" />}
                        </div>
                    </div>
                    {isWin ? (
                        <div className="text-xs text-fg-secondary flex flex-wrap gap-x-3 gap-y-1">
                            {normalAward > 0n && (
                                <span>{t('award')} <span data-testid="ticket-award" className="font-mono text-success">{fmtGlc(normalAward)}</span></span>
                            )}
                            {topBonus > 0n && (
                                <span>{t('topBonus')} <span data-testid="ticket-top-bonus" className="font-mono text-accent-cyan">{fmtGlc(topBonus)}</span></span>
                            )}
                        </div>
                    ) : (
                        <div className="text-xs text-fg-muted">{t('noPrize')}</div>
                    )}
                    {debtBig > 0n && (
                        <div className="text-xs">{t('unpaid')} <span data-testid="ticket-debt" className="font-mono text-warning">{fmtGlc(debtBig)}</span></div>
                    )}
                </div>
            )}

            <div className="flex items-center gap-2 flex-wrap mt-auto">
                {coarse === 'pending' && (
                    <WriteBtn
                        dataTestId="ticket-action-draw"
                        action={() => onRequestDraw(tokenId)}
                        isLoading={busy}
                        disabled={busy}
                        variant="primary"
                        size="sm"
                    >
                        <Sparkles size={13} className="mr-1" /> {feeStr ? t('requestDrawFee', { fee: Number(feeStr).toFixed(5) }) : t('requestDraw')}
                    </WriteBtn>
                )}

                {coarse === 'drawing' && fine !== 'recoverable' && (
                    <span className="text-xs text-fg-muted inline-flex items-center gap-1">
                        <Loader2 size={12} className="animate-spin" /> {t('waitingCallback')}
                    </span>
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
        </div>
    );
}
