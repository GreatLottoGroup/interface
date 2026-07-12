'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/cn';
import { formatAmount } from '@/launch/hooks/globalVars';
import NftSvgImage from '@/launch/components/NftSvgImage';
import WriteBtn from '@/launch/components/writeBtn';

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
export default function DrawnTicketCard({ ticket, svgSrc, coinName, decimals = 18, payout = 0n, claimBusy, onClaimPayout }) {
    const t = useTranslations('ScratchCard');
    const tokenId = ticket.tokenId;
    const idStr = tokenId?.toString?.() ?? String(tokenId);
    const bonus = BigInt(ticket.bonus ?? 0);
    const isWinning = bonus > 0n;
    const fmt = (whole) => formatAmount(BigInt(whole ?? 0) * (10n ** BigInt(decimals)), decimals);

    // Header aligned to WaitingCardCard: source-card name (bold) + a card/ticket id
    // line + a result pill. The Ticket references its source Card via `cardTokenId`
    // (`ticket.card` is that Card, fetched by the loader).
    const card = ticket.card ?? {};
    const rawCardId = ticket.cardTokenId ?? card.tokenId;
    const cardIdStr = rawCardId != null ? (rawCardId.toString?.() ?? String(rawCardId)) : null;
    const name = card.name || t('explore.cardFallback', { tokenId: cardIdStr ?? idStr });

    return (
        <div
            data-testid="scratch-card"
            data-token-id={idStr}
            className={cn(
                'rounded-lg border flex flex-col',
                isWinning ? 'border-success/40 bg-success/5' : 'border-border-subtle bg-white/[0.02]',
            )}
        >
            <div className="p-3 pb-2">
                <NftSvgImage src={svgSrc ?? null} alt={t('mine.ticketNftAlt', { tokenId: idStr })} className="max-w-md" />
            </div>
            <div className="px-4 pb-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">{name}</div>
                        <div className="text-[0.7rem] text-fg-muted font-mono">
                            {cardIdStr != null && <>{t('mine.cardShort')} #{cardIdStr} · </>}
                            {t('mine.ticketShort')} #{idStr}
                        </div>
                    </div>
                    <ResultBadge isWinning={isWinning} t={t} />
                </div>
                <div className="text-sm">
                    {isWinning ? (
                        <span className="font-mono text-success" data-testid="drawn-ticket-award">{fmt(bonus)} {coinName}</span>
                    ) : (
                        <span className="font-mono text-fg-muted">{t('mine.noPrize')}</span>
                    )}
                </div>
                {/* Payout-failure fallback: scratchcard unpaid prizes accrue to a per-USER
                    pendingPayout (not per-ticket), redeemed via a single claimPayout(). Surface
                    the claim on winning tickets whenever the account has an unpaid balance. */}
                {(payout ?? 0n) > 0n && isWinning && onClaimPayout && (
                    <WriteBtn dataTestId={`drawn-claim-payout-${idStr}`} action={onClaimPayout} isLoading={claimBusy} variant="primary" size="sm" className="self-start">
                        {t('common.claim')}
                    </WriteBtn>
                )}
            </div>
        </div>
    );
}

/** Win/empty status pill, styled to match CardStatusBadge so the drawn card's
 *  header reads the same as the waiting card's (name + id + right-aligned badge). */
function ResultBadge({ isWinning, t }) {
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border',
                'text-[0.7rem] font-mono uppercase tracking-wider',
                isWinning ? 'bg-success/15 text-success border-success/30' : 'bg-fg-muted/15 text-fg-muted border-fg-muted/30',
            )}
        >
            <span className={cn('h-1.5 w-1.5 rounded-full', isWinning ? 'bg-success' : 'bg-fg-muted')} />
            {isWinning ? t('common.winner') : t('common.empty')}
        </span>
    );
}
