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
 * LIST view of the `waiting` filter: a real table (matching the buy-card ListTable
 * look) with a leading NFT thumbnail column. Draw action per-row reuses the SAME
 * DrawGate-in-a-Modal entry as WaitingCardCard, with identical status gating.
 */
export default function WaitingCardTable({
    rows, svgById, getTokenName, fee, openGateTokenId, onOpenGate, onCloseGate, onDraw,
}) {
    const t = useTranslations('ScratchCard');
    return (
        <div className="overflow-x-auto rounded-md border border-border-subtle">
            <table className="min-w-full text-sm">
                <thead>
                    <tr className="text-xs uppercase tracking-wider text-fg-muted bg-bg-overlay/40">
                        <th className="text-left px-3 py-2 font-medium">{t('explore.headerCard')}</th>
                        <th className="text-right px-3 py-2 font-medium">{t('mine.cardsHeld')}</th>
                        <th className="text-right px-3 py-2 font-medium">{t('mine.cardsTopPrize')}</th>
                        <th className="text-center px-3 py-2 font-medium">{t('explore.headerStatus')}</th>
                        <th className="text-right px-3 py-2 font-medium">{t('mine.tableActions')}</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((group) => (
                        <WaitingCardTableRow
                            key={group.tokenId.toString()}
                            t={t}
                            group={group}
                            svgSrc={svgById[group.tokenId.toString()]}
                            coinName={getTokenName(group.ov?.card?.payToken) || 'GLC'}
                            fee={fee}
                            gateOpen={openGateTokenId != null && openGateTokenId === group.tokenId}
                            onOpenGate={onOpenGate}
                            onCloseGate={onCloseGate}
                            onDraw={onDraw}
                        />
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function WaitingCardTableRow({ t, group, svgSrc, coinName, fee, gateOpen, onOpenGate, onCloseGate, onDraw }) {
    const { tokenId, ov, balance } = group;
    const card = ov?.card ?? {};
    const status = group.status ?? 'active';
    // Fail-closed: only active / paused are drawable; stopped (and non-canonical) disable.
    const drawDisabled = status !== 'active' && status !== 'paused';
    const cap = drawCap(balance);

    const [gateBusy, setGateBusy] = useState(false);
    useEffect(() => { if (!gateOpen) setGateBusy(false); }, [gateOpen]);

    return (
        <tr
            data-testid="scratch-card"
            data-token-id={tokenId.toString()}
            className="border-t border-border-subtle/60 hover:bg-white/[0.02]"
        >
            <td className="px-3 py-2">
                <div className="flex items-center gap-3">
                    <div className="w-16 shrink-0">
                        <CardSvgImage tokenId={tokenId} src={svgSrc} />
                    </div>
                    <div className="min-w-0">
                        <div className="font-medium truncate max-w-[12rem]">{card.name || t('explore.cardFallback', { tokenId })}</div>
                        <div className="text-[0.7rem] text-fg-muted font-mono">#{tokenId.toString()}</div>
                    </div>
                </div>
            </td>
            <td className="px-3 py-2 text-right font-mono">{balance.toString()}</td>
            <td className="px-3 py-2 text-right font-mono">{formatWholeToken(topPrize(card.awards))} {coinName}</td>
            <td className="px-3 py-2 text-center"><CardStatusBadge status={status} /></td>
            <td className="px-3 py-2 text-right">
                <div className="inline-flex flex-col items-end gap-1">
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
                        <span className="text-[0.7rem] text-warning">{t('mine.stoppedCantDraw')}</span>
                    )}
                </div>
            </td>

            {/* Draw gate lives in a modal (same as WaitingCardCard): opens on 「开奖」,
                closes on backdrop / Esc / DrawGate's own X — all wired to onCloseGate.
                Modal renders null when closed and portals to document.body when open,
                so it emits no in-row DOM (safe as a direct <tr> child). */}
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
        </tr>
    );
}
