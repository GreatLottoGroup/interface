'use client';

import { useTranslations } from 'next-intl';
import { Sparkles } from 'lucide-react';

import WriteBtn from '@/launch/components/writeBtn';
import { formatWholeToken, MaxDrawQuantity } from '@/launch/hooks/globalVars';

import CardSvgImage from '@/launch/scratchcard/components/CardSvgImage';
import CardStatusBadge from '@/launch/scratchcard/components/CardStatusBadge';
import DrawGate from './DrawGate';

/** Max drawable per tx for this holding: min(balance, MAX_DRAW_QUANTITY=10). */
function drawCap(balance) {
    const b = BigInt(balance ?? 0);
    const max = BigInt(MaxDrawQuantity);
    return Number(b > max ? max : b);
}

function topPrize(awards) {
    let m = 0n;
    for (const row of awards ?? []) {
        const p = BigInt(Array.isArray(row) ? row[0] : row.prize ?? 0);
        if (p > m) m = p;
    }
    return m;
}

/**
 * A held Card in the `waiting` filter (openspec change: scratchcard-draw-reveal-redesign).
 *
 * Renders the enlargeable card NFT, held count, status badge, and the「开奖」entry
 * that opens an inline DrawGate. Status gating (F9): only `active` cards can be
 * drawn — paused/stopped disable the entry and show the reason, because
 * `burnCardForDraw` reverts (ErrorCardPaused / ErrorCardStopped) otherwise.
 */
export default function WaitingCardCard({ group, svgSrc, coinName, gateOpen, fee, onOpenGate, onCloseGate, onDraw }) {
    const t = useTranslations('ScratchCard');
    const { tokenId, ov, balance } = group;
    const card = ov?.card ?? {};
    const status = group.status ?? 'active';
    const active = status === 'active';
    const cap = drawCap(balance);

    return (
        <div
            data-testid="scratch-card"
            data-token-id={tokenId.toString()}
            className="rounded-lg border border-border-subtle bg-white/[0.02] flex flex-col"
        >
            <div className="p-3 pb-2"><CardSvgImage tokenId={tokenId} src={svgSrc} /></div>
            <div className="px-4 pb-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">{card.name || t('explore.cardFallback', { tokenId })}</div>
                        <div className="text-[0.7rem] text-fg-muted font-mono">#{tokenId.toString()}</div>
                    </div>
                    <CardStatusBadge status={status} />
                </div>
                <div className="text-xs text-fg-muted">
                    {t('mine.cardsHeld')}: <span className="font-mono text-fg-secondary">{balance.toString()}</span> · {t('mine.cardsTopPrize')}:{' '}
                    <span className="font-mono text-fg-secondary">{formatWholeToken(topPrize(card.awards))} {coinName}</span>
                </div>

                {gateOpen ? (
                    <div className="mt-1 rounded-md border border-border-subtle bg-bg-overlay/30 p-3">
                        <DrawGate
                            tokenId={tokenId}
                            svgSrc={svgSrc}
                            coinName={coinName}
                            maxQty={cap}
                            fee={fee}
                            onDraw={(q) => onDraw(tokenId, q)}
                            onCancel={onCloseGate}
                        />
                    </div>
                ) : (
                    <div className="mt-1 flex flex-col gap-1">
                        <WriteBtn
                            action={() => onOpenGate(tokenId)}
                            disabled={!active}
                            variant="primary"
                            size="sm"
                            dataTestId="card-action-open-gate"
                        >
                            <Sparkles size={12} /> {t('mine.drawGate.openCta')}
                        </WriteBtn>
                        {!active && (
                            <span className="text-[0.7rem] text-warning">
                                {status === 'stopped' ? t('mine.stoppedCantDraw') : t('mine.pausedCantDraw')}
                            </span>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
