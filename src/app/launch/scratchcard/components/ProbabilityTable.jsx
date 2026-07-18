'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/cn';
import { usd } from '@/launch/components/coinShow';

/**
 * Read-only table showing per-tier probability + EV.
 *
 * Two modes:
 *   - issuer-preview: only `tiers` from calcStats; just initial probability/EV
 *   - buyer-detail: pass `awardRemaining` + `cardsRemaining` to compute live %
 *
 * @param {object} props
 * @param {Array<{ prize: bigint, count: bigint, probability: number, ev: number }>} props.tiers
 * @param {bigint} props.emptyCount
 * @param {bigint} [props.cardsRemaining]      — live remaining cards (buyer mode)
 * @param {bigint[]} [props.awardRemaining]    — live per-tier remaining counts (buyer mode)
 * @param {(amount: bigint) => string} [props.formatAmount]   — display helper for prize / EV.
 *        Callers pass a unit-aware formatter (whole-token vs wei differs per page); the prize
 *        column wraps its RESULT in a `$` coinShow chip, so this must return a human-readable
 *        numeric string (which it already does at every call site).
 */
export default function ProbabilityTable({
    tiers,
    emptyCount,
    cardsRemaining,
    awardRemaining,
    formatAmount = (v) => v?.toString?.() ?? '—',
}) {
    const t = useTranslations('ScratchCard.probabilityTable');
    const isLive = cardsRemaining != null && awardRemaining && awardRemaining.length === tiers.length;
    const liveCards = isLive ? cardsRemaining : 0n;

    // live empty count = liveCards - sum(awardRemaining)
    let liveEmpty = 0n;
    if (isLive) {
        let sumLive = 0n;
        for (const r of awardRemaining) sumLive += BigInt(r);
        liveEmpty = liveCards > sumLive ? liveCards - sumLive : 0n;
    }

    return (
        <div className="overflow-x-auto rounded-md border border-border-subtle bg-bg-overlay/30">
            <table className="min-w-full text-sm">
                <thead>
                    <tr className="text-xs uppercase tracking-wider text-fg-muted border-b border-border-subtle">
                        <th className="text-left font-medium px-3 py-2">{t('tier')}</th>
                        <th className="text-right font-medium px-3 py-2">{t('prize')}</th>
                        <th className="text-right font-medium px-3 py-2">{t('initialCount')}</th>
                        {isLive && <th className="text-right font-medium px-3 py-2">{t('remaining')}</th>}
                        <th className="text-right font-medium px-3 py-2">{t('initialP')}</th>
                        {isLive && <th className="text-right font-medium px-3 py-2">{t('liveP')}</th>}
                        <th className="text-right font-medium px-3 py-2">{t('ev')}</th>
                    </tr>
                </thead>
                <tbody>
                    {tiers.map((t, i) => {
                        const liveRem = isLive ? BigInt(awardRemaining[i] ?? 0) : null;
                        const liveP = isLive && liveCards > 0n
                            ? Number(liveRem) / Number(liveCards)
                            : null;
                        return (
                            <tr key={i} className="border-b border-border-subtle/60 last:border-b-0">
                                <td className="px-3 py-2 font-mono text-fg-muted">{i + 1}</td>
                                {/* PRIZE is denominated in the card's stablecoin — render the
                                    unit-normalized string in a "$" coinShow chip. isFormat=true
                                    because formatAmount already produced a human-readable value. */}
                                <td className="px-3 py-2 text-right">{usd(formatAmount(t.prize), true)}</td>
                                <td className="px-3 py-2 text-right font-mono">{t.count.toString()}</td>
                                {isLive && (
                                    <td className="px-3 py-2 text-right font-mono">
                                        {liveRem.toString()}
                                    </td>
                                )}
                                <td className="px-3 py-2 text-right font-mono">{pct(t.probability)}</td>
                                {isLive && (
                                    <td className={cn(
                                        'px-3 py-2 text-right font-mono',
                                        liveP != null && liveP > t.probability && 'text-success',
                                        liveP != null && liveP < t.probability && 'text-warning',
                                    )}>
                                        {liveP != null ? pct(liveP) : '—'}
                                    </td>
                                )}
                                <td className="px-3 py-2 text-right font-mono">{formatAmount(BigInt(Math.floor(t.ev)))}</td>
                            </tr>
                        );
                    })}
                    {/* empty row */}
                    <tr className="bg-white/[0.02] text-xs italic text-fg-muted">
                        <td className="px-3 py-2 font-mono">—</td>
                        <td className="px-3 py-2 text-right">{t('empty')}</td>
                        <td className="px-3 py-2 text-right font-mono">{emptyCount?.toString?.() ?? '—'}</td>
                        {isLive && (
                            <td className="px-3 py-2 text-right font-mono">{liveEmpty.toString()}</td>
                        )}
                        <td className="px-3 py-2 text-right font-mono">
                            {pct(quantityNum(emptyCount, tiers, true))}
                        </td>
                        {isLive && (
                            <td className="px-3 py-2 text-right font-mono">
                                {liveCards > 0n ? pct(Number(liveEmpty) / Number(liveCards)) : '—'}
                            </td>
                        )}
                        <td className="px-3 py-2 text-right">—</td>
                    </tr>
                </tbody>
            </table>
        </div>
    );
}

function pct(p) {
    if (p == null || Number.isNaN(p)) return '—';
    return `${(p * 100).toFixed(2)}%`;
}

function quantityNum(emptyCount, tiers, ratio = false) {
    let total = 0n;
    for (const t of tiers) total += BigInt(t.count);
    total += BigInt(emptyCount ?? 0);
    if (!ratio) return Number(total);
    return total === 0n ? 0 : Number(BigInt(emptyCount ?? 0)) / Number(total);
}
