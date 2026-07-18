'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/cn';

/**
 * Issuer-side profit / cost preview. Pure read-only display of `calcStats` output.
 *
 * @param {object} props
 * @param {ReturnType<typeof import('../lib/awards').calcStats>} props.stats
 * @param {(amt: bigint) => string} props.formatAmount  — token-aware formatter
 * @param {string} [props.coinName]
 */
export default function ProfitSummary({ stats, formatAmount = (v) => v.toString(), coinName = '' }) {
    const t = useTranslations('ScratchCard.profitSummary');
    const items = [
        {
            label: t('totalRevenue'),
            value: formatAmount(stats.totalRevenue),
            sub: t('totalRevenueSub', { coin: coinName }),
        },
        {
            label: t('totalPrizePool'),
            value: formatAmount(stats.totalBonus),
            sub: t('totalPrizePoolSub', { coin: coinName }),
        },
        {
            label: t('upfrontCost'),
            value: formatAmount(stats.upfrontCost),
            sub: t('upfrontCostSub'),
            highlight: 'warning',
        },
        {
            label: t('winRate'),
            value: pct(stats.overallWinRate),
            sub: t('winRateSub', {
                winning: stats.winningCount.toString(),
                total: (BigInt(stats.winningCount) + BigInt(stats.emptyCount)).toString(),
            }),
        },
        {
            label: t('rtp'),
            value: pct(stats.rtp),
            sub: t('rtpSub'),
        },
        {
            label: t('grossMargin'),
            value: pct(stats.grossMargin),
            sub: t('grossMarginSub'),
            highlight: stats.grossMargin > 0 ? 'success' : 'danger',
        },
        {
            label: t('netMargin'),
            value: pct(stats.netMargin),
            sub: t('netMarginSub'),
            highlight: stats.netMargin > 0 ? 'success' : 'danger',
        },
    ];

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {items.map((it) => (
                <StatCard key={it.label} {...it} />
            ))}
        </div>
    );
}

function StatCard({ label, value, sub, highlight }) {
    return (
        <div className="rounded-md border border-border-subtle bg-white/[0.02] p-3">
            <div className="text-xs uppercase tracking-wider text-fg-muted mb-1">{label}</div>
            <div className={cn('text-base font-semibold font-mono',
                highlight === 'success' && 'text-success',
                highlight === 'warning' && 'text-warning',
                highlight === 'danger' && 'text-danger',
                !highlight && 'text-fg',
            )}>
                {value}
            </div>
            {sub && <div className="text-xs text-fg-muted mt-1">{sub}</div>}
        </div>
    );
}

function pct(p) {
    if (p == null || Number.isNaN(p) || !Number.isFinite(p)) return '—';
    return `${(p * 100).toFixed(2)}%`;
}
