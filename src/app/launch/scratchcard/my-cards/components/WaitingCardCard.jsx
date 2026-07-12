'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Sparkles } from 'lucide-react';

import WriteBtn from '@/launch/components/writeBtn';
import Modal from '@/launch/components/Modal';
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
 * that opens the DrawGate in a modal (`@/launch/components/Modal`). Status gating:
 * ONLY `stopped` cards disable the entry (`burnCardForDraw` reverts ErrorCardStopped).
 * `paused` cards ARE drawable — pause only halts new sales, not drawing owned cards
 * (upstream contract `burnCardForDraw` no longer reverts on isPaused). The PAUSED
 * badge still shows as info.
 */
export default function WaitingCardCard({ group, svgSrc, coinName, gateOpen, fee, onOpenGate, onCloseGate, onDraw }) {
    const t = useTranslations('ScratchCard');
    const { tokenId, ov, balance } = group;
    const card = ov?.card ?? {};
    const status = group.status ?? 'active';
    // Fail-closed: only active / paused are drawable; stopped (and any non-canonical
    // status like 'unknown') disable the entry. Pause only halts sales, not drawing.
    const drawDisabled = status !== 'active' && status !== 'paused';
    const cap = drawCap(balance);

    // While a draw tx is in flight, DrawGate reports busy so the modal can't be
    // dismissed mid-tx (DrawGate already disables its own X). Reset when the gate closes.
    const [gateBusy, setGateBusy] = useState(false);
    useEffect(() => { if (!gateOpen) setGateBusy(false); }, [gateOpen]);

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

                <div className="mt-1 flex flex-col gap-1">
                    <WriteBtn
                        action={() => onOpenGate(tokenId)}
                        disabled={drawDisabled}
                        variant="primary"
                        size="sm"
                        dataTestId="card-action-open-gate"
                    >
                        <Sparkles size={12} /> {t('mine.drawGate.openCta')}
                    </WriteBtn>
                    {drawDisabled && (
                        <span className="text-[0.7rem] text-warning">
                            {t('mine.stoppedCantDraw')}
                        </span>
                    )}
                </div>
            </div>

            {/* Draw gate lives in a modal (not inline): opens on 「开奖」, closes on
                backdrop / Esc / DrawGate's own X — all wired to onCloseGate. */}
            <Modal open={gateOpen} onClose={onCloseGate} closable={!gateBusy} ariaLabel={t('mine.drawGate.title')} testId="draw-modal">
                <DrawGate
                    tokenId={tokenId}
                    svgSrc={svgSrc}
                    coinName={coinName}
                    maxQty={cap}
                    fee={fee}
                    onDraw={(q) => onDraw(tokenId, q)}
                    onCancel={onCloseGate}
                    onBusyChange={setGateBusy}
                />
            </Modal>
        </div>
    );
}
