'use client';

import { useState, useEffect } from 'react'
import { useAccount } from 'wagmi'
import { useTranslations } from 'next-intl'

import useSalesChannel from '@/launch/hooks/contracts/SalesChannel'

import Card from '@/launch/components/card'
import Metric, { MetricList } from '@/launch/components/metric'
import { address } from '@/launch/components/coinShow'
import { GreatCoinDecimals, formatAmount } from '@/launch/hooks/globalVars'
import { chunkedAll } from '@/launch/scratchcard/lib/rpcChunk'
import { cn } from '@/lib/cn'

const PAGE_SIZE = 20n; // 合约 MAX_CHANNEL_PAGE 上限（count ≤ 20）
const ROW_CONCURRENCY = 8; // 每行两次额度读取的并发上限，护住免费 RPC 速率

const pending = (accrued, withdrawn) => (accrued > withdrawn ? accrued - withdrawn : 0n);

// 管理员视角：全量渠道列表 + 每渠道累计/已提/待提分润明细。
// 比 channel/components/channelList.js 富一层：每行多两列 accruedOf/withdrawnOf。
export default function ChannelAdmin() {

    const { address: accountAddress } = useAccount();
    const t = useTranslations('Management.channelAdmin');

    const [ledger, setLedger] = useState({ accrued: 0n, withdrawn: 0n });
    const [count, setCount] = useState(0n);
    const [startId, setStartId] = useState(1n);
    const [rows, setRows] = useState([]);
    const [error, setError] = useState(null);

    const {
        getChannelCount, getChannelsPaged,
        totalAccrued, totalWithdrawn,
        accruedOf, withdrawnOf,
    } = useSalesChannel();

    const loadPage = async (start, alive = () => true) => {
        setError(null);
        try {
            const [total, accrued, withdrawn, page] = await Promise.all([
                getChannelCount(),
                totalAccrued(),
                totalWithdrawn(),
                getChannelsPaged(start, PAGE_SIZE),
            ]);
            if (!alive()) return;
            // 每渠道额度按 chnId（accruedOf/withdrawnOf 入参是 id，不是地址）有界并发拉取
            const detail = await chunkedAll(page, ROW_CONCURRENCY, async (c) => {
                const [acc, wdn] = await Promise.all([accruedOf(c.id), withdrawnOf(c.id)]);
                return {
                    id: c.id,
                    chn: c.chn,
                    name: c.name,
                    accrued: acc,
                    withdrawn: wdn,
                    pending: pending(acc, wdn),
                };
            });
            if (!alive()) return;
            setCount(total);
            setLedger({ accrued, withdrawn });
            setStartId(start);
            setRows(detail);
        } catch (e) {
            if (!alive()) return;
            console.error(e);
            setError(e?.shortMessage || e?.message || 'Failed to load channels');
        }
    };

    const refresh = async (alive = () => true) => {
        await loadPage(startId, alive);
    };

    useEffect(() => {
        let alive = true;
        loadPage(1n, () => alive);
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountAddress]);

    const globalPending = pending(ledger.accrued, ledger.withdrawn);

    const hasPrev = startId > 1n;
    const hasNext = startId + PAGE_SIZE <= count;

    const goPrev = () => {
        if (!hasPrev) return;
        const next = startId > PAGE_SIZE ? startId - PAGE_SIZE : 1n;
        loadPage(next);
    };

    const goNext = () => {
        if (!hasNext) return;
        loadPage(startId + PAGE_SIZE);
    };

    const fmt = (v) => `${formatAmount(v, GreatCoinDecimals)} GLC`;

    return (
        <Card title={t('title')} reload={refresh}>
            <div className="flex flex-col gap-4">
                {error && (
                    <div className="py-3 px-3 text-xs text-warning bg-warning/10 border border-warning/30 rounded-md">
                        {error}
                    </div>
                )}
                <MetricList>
                    <Metric label={t('totalAccrued')}>
                        <span className="font-mono text-sm">{fmt(ledger.accrued)}</span>
                    </Metric>
                    <Metric label={t('totalWithdrawn')}>
                        <span className="font-mono text-sm text-fg-secondary">{fmt(ledger.withdrawn)}</span>
                    </Metric>
                    <Metric label={t('globalPending')}>
                        <span className="font-mono text-sm text-accent-cyan">{fmt(globalPending)}</span>
                    </Metric>
                    <Metric label={t('channels')}>
                        <span className="font-mono text-sm">{count.toString()}</span>
                    </Metric>
                </MetricList>

                <div className="overflow-x-auto -mx-1">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-border-subtle">
                                <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">{t('colId')}</th>
                                <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">{t('colName')}</th>
                                <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">{t('colAddress')}</th>
                                <th className="text-right text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">{t('colAccrued')}</th>
                                <th className="text-right text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">{t('colWithdrawn')}</th>
                                <th className="text-right text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">{t('colPending')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.length === 0 && (
                                <tr>
                                    <td colSpan={6} className="px-2 py-4 text-center text-fg-muted">
                                        {t('empty')}
                                    </td>
                                </tr>
                            )}
                            {rows.map((item) => (
                                <tr
                                    key={item.id.toString()}
                                    className={cn('border-b border-white/[0.04] last:border-b-0 hover:bg-bg-overlay')}
                                >
                                    <td className="px-2 py-2 font-mono">#{item.id.toString()}</td>
                                    <td className="px-2 py-2">{item.name}</td>
                                    <td className="px-2 py-2">{address(item.chn)}</td>
                                    <td className="px-2 py-2 font-mono text-right">{fmt(item.accrued)}</td>
                                    <td className="px-2 py-2 font-mono text-right text-fg-secondary">{fmt(item.withdrawn)}</td>
                                    <td className="px-2 py-2 font-mono text-right text-accent-cyan">{fmt(item.pending)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="flex items-center justify-between gap-3">
                    <button
                        type="button"
                        onClick={goPrev}
                        disabled={!hasPrev}
                        className={cn(
                            'h-9 px-4 rounded-md text-sm border border-border-subtle bg-bg-base text-fg-secondary',
                            'hover:text-fg hover:bg-bg-overlay transition-colors disabled:opacity-40 disabled:pointer-events-none'
                        )}
                    >
                        {t('prev')}
                    </button>
                    <span className="text-xs text-fg-muted font-mono">
                        {count > 0n ? `#${startId.toString()}…` : '—'}
                    </span>
                    <button
                        type="button"
                        onClick={goNext}
                        disabled={!hasNext}
                        className={cn(
                            'h-9 px-4 rounded-md text-sm border border-border-subtle bg-bg-base text-fg-secondary',
                            'hover:text-fg hover:bg-bg-overlay transition-colors disabled:opacity-40 disabled:pointer-events-none'
                        )}
                    >
                        {t('next')}
                    </button>
                </div>
            </div>
        </Card>
    );
}
