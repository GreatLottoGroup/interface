'use client';

import { useTranslations } from 'next-intl';
import { Crown } from 'lucide-react';

import { amount } from '@/launch/components/coinShow';
import { Ball } from '@/launch/components/balls';
import {
    PRIZE_TIERS, OVERALL_WIN_RATE, RETURN_RATE,
} from '@/launch/lottery/lib/prizeTiers';

const pct = (p) => (p == null ? '—' : `${(p * 100).toFixed(2)}%`);

const GLC_DECIMALS = 18n;
// USD chip with no decimals — `whole` is an integer token amount (number | bigint | string).
const usdWhole = (whole) => amount(whole, true, '$', undefined, 0);

// Win-rate %: rare tiers are far below 0.01%, where toFixed(2) collapses to a
// misleading "0.00%". Keep 2 decimals for >= 0.01%, and switch to 2 significant
// figures (plain decimal, trailing zeros trimmed) below that — e.g. 0.00000067%.
const winPct = (p) => {
    const v = p * 100;
    if (!(v > 0)) return '0%';
    if (v >= 0.01) return `${v.toFixed(2)}%`;
    const decimals = 1 - Math.floor(Math.log10(v)); // 2 significant figures
    return `${v.toFixed(decimals).replace(/\.?0+$/, '')}%`;
};

function SummaryTile({ label, value }) {
    return (
        <div className="rounded-md border border-border-subtle bg-white/[0.02] p-3">
            <div className="text-xs uppercase tracking-wider text-fg-muted mb-1">{label}</div>
            <div className="text-base font-semibold text-fg font-mono tabular-nums">{value}</div>
        </div>
    );
}

// 编号奖级徽章底色：从金色（最高档 index=1）渐变到背景色（最低档 index=末位），
// 让越靠前（越稀有/越值钱）的档越「金」，越常见的档越融入背景。
const GOLD_RGB = [212, 175, 55];   // #D4AF37 金
const BG_RGB = [16, 21, 41];       // #101529 ≈ 表面背景色
function numberedTierStyle(index) {
    const maxIndex = PRIZE_TIERS.length - 1;          // 末位编号档（jackpot 占 index 0）
    const span = Math.max(maxIndex - 1, 1);
    const tt = Math.min(Math.max((index - 1) / span, 0), 1);
    const c = GOLD_RGB.map((g, k) => Math.round(g + (BG_RGB[k] - g) * tt));
    const lum = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    return {
        background: `rgb(${c[0]} ${c[1]} ${c[2]})`,
        color: lum > 128 ? '#1a1608' : '#E6EDF3', // 金色档用深字，暗色档用浅字，保证对比
    };
}

/** 奖级徽章：头奖用皇冠渐变胶囊，其余用类硬币的圆形编号徽章（底色金→背景渐变）。 */
function TierBadge({ index, isJackpot, jackpotLabel }) {
    if (isJackpot) {
        return (
            <span className={
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ' +
                'text-accent-cyan border border-accent-cyan/40 ' +
                'bg-gradient-to-r from-accent-cyan/20 to-accent-violet/20 shadow-glowCyan'
            }>
                <Crown size={13} className="shrink-0" />
                {jackpotLabel}
            </span>
        );
    }
    return (
        <span
            className={
                'inline-grid place-items-center h-6 w-6 rounded-full text-[0.7rem] font-bold font-mono ' +
                'border border-border-strong shadow-[inset_0_1px_1px_rgba(255,255,255,0.15),0_1px_2px_rgba(0,0,0,0.3)]'
            }
            style={numberedTierStyle(index)}
        >
            {index}
        </span>
    );
}

/** 中奖条件用「球 ×N」表示：蓝球 ×frontHits +（命中后区时）红球 ×1，避免一排球。 */
function MatchBalls({ frontHits, backHit, label }) {
    return (
        <span className="inline-flex items-center gap-3 align-middle whitespace-nowrap" title={label} aria-label={label}>
            {frontHits > 0 && (
                <span className="inline-flex items-center">
                    <Ball type="blue" />
                    <span className="font-mono text-xs text-fg-secondary">×{frontHits}</span>
                </span>
            )}
            {backHit === 1 && (
                <span className="inline-flex items-center">
                    <Ball type="red" />
                    <span className="font-mono text-xs text-fg-secondary">×1</span>
                </span>
            )}
        </span>
    );
}

/**
 * 6+1 prize-tier reference for the lottery buy page. Fixed game constants sourced from
 * `lottery/lib/prizeTiers` (mirrors DrawUtils.sol); the only live input is the jackpot pool.
 *
 * @param {object} props
 * @param {bigint} props.jackpotPool  头奖池金额（wei），头奖行的展示金额。
 */
export default function PrizeTierTable({ jackpotPool = 0n }) {
    const t = useTranslations('Lottery.buyTicket');

    return (
        <div className="space-y-4">
            {/* aggregate rates */}
            <div className="grid grid-cols-2 gap-3">
                <SummaryTile label={t('prizeTiers.summaryWinRate')} value={pct(OVERALL_WIN_RATE)} />
                <SummaryTile label={t('prizeTiers.summaryReturnRate')} value={pct(RETURN_RATE)} />
            </div>

            {/* fixed tier table */}
            <div className="overflow-x-auto rounded-md border border-border-subtle bg-bg-overlay/30">
                <table className="min-w-full text-sm">
                    <thead>
                        <tr className="text-xs uppercase tracking-wider text-fg-muted border-b border-border-subtle">
                            <th className="text-left font-medium px-3 py-2">{t('prizeTiers.colTier')}</th>
                            <th className="text-left font-medium px-3 py-2">{t('prizeTiers.colMatch')}</th>
                            <th className="text-right font-medium px-3 py-2">{t('prizeTiers.colPrize')}</th>
                            <th className="text-right font-medium px-3 py-2">{t('prizeTiers.colOdds')}</th>
                            <th className="text-right font-medium px-3 py-2">{t('prizeTiers.colReturnRate')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {PRIZE_TIERS.map((tier, i) => (
                            <tr key={i} className="border-b border-border-subtle/60 last:border-b-0">
                                <td className="px-3 py-2 whitespace-nowrap">
                                    <TierBadge index={i} isJackpot={tier.isJackpot} jackpotLabel={t('prizeTiers.jackpot')} />
                                </td>
                                <td className="px-3 py-2">
                                    <MatchBalls
                                        frontHits={tier.frontHits}
                                        backHit={tier.backHit}
                                        label={t('prizeTiers.match', { front: tier.frontHits, back: tier.backHit })}
                                    />
                                </td>
                                <td className="px-3 py-2 text-right">
                                    {tier.isJackpot ? (
                                        <span className="inline-flex flex-col items-end">
                                            {jackpotPool > 0n ? usdWhole(jackpotPool / 10n ** GLC_DECIMALS) : <span className="text-fg-muted">—</span>}
                                            <span className="text-[0.7rem] text-fg-muted">{t('prizeTiers.jackpotPrize')}</span>
                                        </span>
                                    ) : usdWhole(tier.prizeValue)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums text-fg-secondary">
                                    {winPct(tier.probability)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums text-fg-secondary">
                                    {pct(tier.returnRate)}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <p className="text-[0.7rem] text-fg-muted leading-relaxed">
                {t('prizeTiers.returnRateNote')}
            </p>
        </div>
    );
}
