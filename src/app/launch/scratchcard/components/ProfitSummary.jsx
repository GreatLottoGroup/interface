'use client';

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
    const items = [
        {
            label: 'Total revenue',
            value: formatAmount(stats.totalRevenue),
            sub: `${coinName} (price × quantity)`,
        },
        {
            label: 'Total prize pool',
            value: formatAmount(stats.totalBonus),
            sub: `${coinName} (sum prize × count)`,
        },
        {
            label: 'Upfront cost',
            value: formatAmount(stats.upfrontCost),
            sub: 'Issuer must deposit this on issue',
            highlight: 'warning',
        },
        {
            label: 'Overall win rate',
            value: pct(stats.overallWinRate),
            sub: `${stats.winningCount.toString()} winning / ${(BigInt(stats.winningCount) + BigInt(stats.emptyCount)).toString()}`,
        },
        {
            label: 'RTP (return to player)',
            value: pct(stats.rtp),
            sub: 'prize pool ÷ revenue',
        },
        {
            label: 'Gross margin',
            value: pct(stats.grossMargin),
            sub: '1 - RTP',
            highlight: stats.grossMargin > 0 ? 'success' : 'danger',
        },
        {
            label: 'Net margin (after 10% fee)',
            value: pct(stats.netMargin),
            sub: 'gross - (channel 3% + sales 7%)',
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
