'use client';

import { useTranslations } from 'next-intl';

import { formatAmount } from '@/launch/hooks/globalVars';
import NftSvgImage from '@/launch/components/NftSvgImage';
import WriteBtn from '@/launch/components/writeBtn';

/**
 * LIST view of the `drawn` filter: a real table (matching the buy-card ListTable
 * look) with a leading Ticket NFT thumbnail column.
 *
 * Like DrawnTicketCard, `ticket.bonus` is stored in WHOLE tokens (the contract
 * scales by 10**decimals at payout via getAmount), so scale UP before formatting —
 * formatting the raw whole value as wei would render dust for a 1-token prize.
 *
 * Actions column: scratchcard payout failures land in a per-USER `_pendingPayouts`
 * balance (not per-ticket debt), redeemed via a single claimPayout(). So the claim
 * button surfaces on winning rows whenever the account has an unpaid balance
 * (`payout > 0`); each button redeems the whole pending amount. The top-of-hub
 * banner remains the always-visible global affordance.
 */
export default function DrawnTicketTable({ rows, svgById, getTokenName, getTokenDecimals, payout = 0n, claimBusy, onClaimPayout }) {
    const t = useTranslations('ScratchCard');
    const hasPending = (payout ?? 0n) > 0n;
    return (
        <div className="overflow-x-auto rounded-md border border-border-subtle">
            <table className="min-w-full text-sm">
                <thead>
                    <tr className="text-xs uppercase tracking-wider text-fg-muted bg-bg-overlay/40">
                        <th className="text-left px-3 py-2 font-medium">{t('mine.tableTicket')}</th>
                        <th className="text-right px-3 py-2 font-medium">{t('mine.tableLinkedCard')}</th>
                        <th className="text-right px-3 py-2 font-medium">{t('mine.tableWon')}</th>
                        <th className="text-center px-3 py-2 font-medium">{t('mine.tableActions')}</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((ticket) => {
                        const card = ticket.card ?? {};
                        const decimals = getTokenDecimals(card?.payToken) ?? 18;
                        const coinName = getTokenName(card?.payToken) || 'GLC';
                        const idStr = ticket.tokenId?.toString?.() ?? String(ticket.tokenId);
                        const rawCardId = ticket.cardTokenId ?? card.tokenId;
                        const cardIdStr = rawCardId != null ? (rawCardId.toString?.() ?? String(rawCardId)) : null;
                        const name = card.name || t('explore.cardFallback', { tokenId: cardIdStr ?? idStr });
                        const bonus = BigInt(ticket.bonus ?? 0);
                        const isWinning = bonus > 0n;
                        const fmt = (whole) => formatAmount(BigInt(whole ?? 0) * (10n ** BigInt(decimals)), decimals);
                        return (
                            <tr
                                key={idStr}
                                data-testid="scratch-card"
                                data-token-id={idStr}
                                className="border-t border-border-subtle/60 hover:bg-white/[0.02]"
                            >
                                <td className="px-3 py-2">
                                    <div className="flex items-center gap-3">
                                        <div className="w-16 shrink-0">
                                            <NftSvgImage src={svgById?.[idStr] ?? null} alt={t('mine.ticketNftAlt', { tokenId: idStr })} />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="font-medium truncate max-w-[12rem]">{name}</div>
                                            <div className="text-[0.7rem] text-fg-muted font-mono">{t('mine.ticketShort')} #{idStr}</div>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-3 py-2 text-right font-mono">
                                    {cardIdStr != null ? <>{t('mine.cardShort')} #{cardIdStr}</> : '—'}
                                </td>
                                <td className="px-3 py-2 text-right font-mono">
                                    {isWinning
                                        ? <span data-testid="drawn-ticket-award" className="text-success">{fmt(bonus)} {coinName}</span>
                                        : <span className="text-fg-muted">{t('mine.noPrize')}</span>}
                                </td>
                                <td className="px-3 py-2 text-center">
                                    {hasPending && isWinning && onClaimPayout ? (
                                        <WriteBtn dataTestId={`drawn-claim-payout-${idStr}`} action={onClaimPayout} isLoading={claimBusy} variant="primary" size="sm">
                                            {t('common.claim')}
                                        </WriteBtn>
                                    ) : (
                                        <span className="text-fg-muted">—</span>
                                    )}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
