'use client';

import { useTranslations } from 'next-intl';
import { formatUnits } from 'viem';

import { cn } from '@/lib/cn';
import NftSvgImage from '@/launch/components/NftSvgImage';
import DrawStateBadge from '@/launch/components/DrawStateBadge';
import { Ball } from '@/launch/components/balls';

import TicketActions from './TicketActions';
import { deriveTicketStatus, toBig } from '../lib/ticketStatus';

const GLC_DECIMALS = 18;
// Lottery award/debt fields are stored in wei (18 dec); whole-GLC tiers → integer string.
// Identical formatter/scaling to <TicketCard> so amounts read the same across views.
const fmtGlc = (x) => `${formatUnits(BigInt(x ?? 0), GLC_DECIMALS)} GLC`;

/**
 * LIST view for lottery tickets: a real <table> (single shared <thead> + mapped rows),
 * one column per confirmed field. Replaces the earlier horizontal-row <TicketRow>.
 * Styling mirrors the scratchcard buy-card ListTable: a leading NFT thumbnail column
 * (click-to-enlarge), then status/numbers/amounts, and a trailing action cell that
 * reuses the SHARED <TicketActions> (same requestDraw/reveal/retry/claimDebt handlers
 * and data-testids as the grid <TicketCard>). Presentation only — no data logic here.
 */
export default function TicketTable({
    items, feeStr, busy,
    onRequestDraw, onReveal, onRetry, onClaimDebt,
}) {
    const t = useTranslations('Lottery.myTickets');

    const statusLabels = {
        pending: t('statusPending'),
        drawing: t('statusDrawing'),
        drawn: t('statusDrawn'),
        recoverable: t('statusRecoverable'),
    };

    return (
        <div className="overflow-x-auto rounded-md border border-border-subtle">
            <table className="min-w-full text-sm">
                <thead>
                    <tr className="text-xs uppercase tracking-wider text-fg-muted bg-bg-overlay/40">
                        <th className="text-left px-3 py-2 font-medium">{t('headerTicket')}</th>
                        <th className="text-left px-3 py-2 font-medium">{t('headerStatus')}</th>
                        <th className="text-left px-3 py-2 font-medium">{t('drawnNumbers')}</th>
                        <th className="text-right px-3 py-2 font-medium">{t('award')}</th>
                        <th className="text-right px-3 py-2 font-medium">{t('topBonus')}</th>
                        <th className="text-right px-3 py-2 font-medium">{t('unpaid')}</th>
                        <th className="text-right px-3 py-2 font-medium">{t('headerActions')}</th>
                    </tr>
                </thead>
                <tbody>
                    {items.map(({ tk, key, watchEntry, debt, src }) => {
                        const tokenId = tk.tokenId;
                        const idStr = tokenId?.toString?.() ?? String(tokenId);
                        const { coarse, fine } = deriveTicketStatus(tk, watchEntry, debt);

                        const normalAward = toBig(tk.normalAward);
                        const topBonus = toBig(tk.topBonusAmount);
                        const debtBig = toBig(debt);
                        const drawNums = Array.from(tk.drawNumber ?? []).map((n) => Number(n));
                        const frontNums = drawNums.slice(0, 6);
                        const backNum = drawNums[6];
                        const isWin = normalAward > 0n || topBonus > 0n;
                        const isDrawn = coarse === 'drawn';

                        return (
                            <tr
                                key={key ?? idStr}
                                data-token-id={idStr}
                                className={cn(
                                    'border-t border-border-subtle/60 hover:bg-white/[0.02]',
                                    isWin && isDrawn && 'bg-success/5',
                                )}
                            >
                                <td className="px-3 py-2">
                                    <div className="flex items-center gap-3">
                                        <div className="w-16 shrink-0">
                                            <NftSvgImage src={src ?? null} alt={t('nftAlt', { tokenId: idStr })} />
                                        </div>
                                        <span className="font-mono text-fg">#{idStr}</span>
                                    </div>
                                </td>
                                <td className="px-3 py-2">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                        <span data-testid="ticket-status"><DrawStateBadge status={coarse} labels={statusLabels} /></span>
                                        {fine === 'recoverable' && <DrawStateBadge status="recoverable" labels={statusLabels} />}
                                    </div>
                                </td>
                                <td className="px-3 py-2">
                                    {isDrawn ? (
                                        <div data-testid="ticket-drawn-numbers" className="flex flex-wrap items-center">
                                            {frontNums.map((n, i) => <Ball key={`f${i}`} number={n} type="blue" testid="drawn-ball" />)}
                                            {backNum != null && <Ball key="b" number={backNum} type="red" testid="drawn-ball" />}
                                        </div>
                                    ) : (
                                        <span className="text-fg-muted">—</span>
                                    )}
                                </td>
                                <td className="px-3 py-2 text-right font-mono">
                                    {isDrawn && normalAward > 0n
                                        ? <span data-testid="ticket-award" className="text-success">{fmtGlc(normalAward)}</span>
                                        : <span className="text-fg-muted">—</span>}
                                </td>
                                <td className="px-3 py-2 text-right font-mono">
                                    {isDrawn && topBonus > 0n
                                        ? <span data-testid="ticket-top-bonus" className="text-accent-cyan">{fmtGlc(topBonus)}</span>
                                        : <span className="text-fg-muted">—</span>}
                                </td>
                                <td className="px-3 py-2 text-right font-mono">
                                    {debtBig > 0n
                                        ? <span data-testid="ticket-debt" className="text-warning">{fmtGlc(debtBig)}</span>
                                        : <span className="text-fg-muted">—</span>}
                                </td>
                                <td className="px-3 py-2">
                                    <TicketActions
                                        coarse={coarse}
                                        fine={fine}
                                        watchEntry={watchEntry}
                                        tokenId={tokenId}
                                        debtBig={debtBig}
                                        feeStr={feeStr}
                                        busy={busy}
                                        onRequestDraw={onRequestDraw}
                                        onReveal={onReveal}
                                        onRetry={onRetry}
                                        onClaimDebt={onClaimDebt}
                                        className="flex items-center gap-2 flex-wrap justify-end"
                                    />
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
