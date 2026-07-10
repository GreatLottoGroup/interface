'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/cn';
import { formatAmount } from '@/launch/hooks/globalVars';
import NftSvgImage from '@/launch/components/NftSvgImage';

/**
 * A minted Ticket in the `drawn` filter (openspec change: scratchcard-draw-reveal-redesign).
 *
 * Renders the on-chain Ticket NFT (click-to-enlarge, req 8) + a win/empty label —
 * NO ScratchOverlay (req 5: the prize was already revealed by the on-chain draw).
 *
 * `ticket.bonus` is stored in WHOLE tokens (the contract scales by 10**decimals at
 * payout via getAmount), so scale UP before formatting — formatting the raw whole
 * value as wei would render "0.000…001" dust for a 1-token prize.
 */
export default function DrawnTicketCard({ ticket, svgSrc, coinName, decimals = 18 }) {
    const t = useTranslations('ScratchCard');
    const tokenId = ticket.tokenId;
    const idStr = tokenId?.toString?.() ?? String(tokenId);
    const bonus = BigInt(ticket.bonus ?? 0);
    const isWinning = bonus > 0n;
    const fmt = (whole) => formatAmount(BigInt(whole ?? 0) * (10n ** BigInt(decimals)), decimals);

    return (
        <div
            data-testid="scratch-card"
            data-token-id={idStr}
            className={cn(
                'rounded-lg border p-3 flex flex-col gap-2',
                isWinning ? 'border-success/40 bg-success/5' : 'border-border-subtle bg-bg-overlay/30',
            )}
        >
            <NftSvgImage src={svgSrc ?? null} alt={t('mine.ticketNftAlt', { tokenId: idStr })} />
            <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-mono text-[0.7rem] text-fg-muted">{t('mine.ticketShort')} #{idStr}</span>
                {isWinning ? (
                    <span className="text-[0.7rem] text-success font-mono uppercase tracking-wider">{t('common.winner')}</span>
                ) : (
                    <span className="text-[0.7rem] text-fg-muted font-mono uppercase tracking-wider">{t('common.empty')}</span>
                )}
            </div>
            <div className="text-sm">
                {isWinning ? (
                    <span className="font-mono text-success" data-testid="drawn-ticket-award">{fmt(bonus)} {coinName}</span>
                ) : (
                    <span className="font-mono text-fg-muted">{t('mine.noPrize')}</span>
                )}
            </div>
        </div>
    );
}
