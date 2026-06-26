'use client';

import { useState, useEffect } from 'react'
import { useAccount } from 'wagmi'
import { useTranslations } from 'next-intl'

import useSalesChannel from '@/launch/hooks/contracts/SalesChannel'

import Card from '@/launch/components/card'
import Metric, { MetricList } from '@/launch/components/metric'
import { address } from '@/launch/components/coinShow'
import { GreatCoinDecimals, formatAmount } from '@/launch/hooks/globalVars'
import { cn } from '@/lib/cn'

const PAGE_SIZE = 20n; // 合约 MAX_CHANNEL_PAGE 上限（count ≤ 20）

export default function ChannelList() {

    const { address: accountAddress } = useAccount();
    const t = useTranslations('Channel.list');

    const [ledger, setLedger] = useState({ accrued: 0n, withdrawn: 0n });
    const [count, setCount] = useState(0n);
    const [startId, setStartId] = useState(1n);
    const [channelList, setChannelList] = useState([]);

    const {
        getChannelCount, getChannelsPaged,
        totalAccrued, totalWithdrawn,
    } = useSalesChannel();

    const loadPage = async (start, alive = () => true) => {
        const [total, accrued, withdrawn, page] = await Promise.all([
            getChannelCount(),
            totalAccrued(),
            totalWithdrawn(),
            getChannelsPaged(start, PAGE_SIZE),
        ]);
        if (!alive()) return;
        setCount(total);
        setLedger({ accrued, withdrawn });
        setStartId(start);
        setChannelList(page.map((c) => ({ id: c.id, chn: c.chn, name: c.name })));
    };

    const refreshChannelList = async (alive = () => true) => {
        await loadPage(startId, alive);
    };

    useEffect(() => {
        let alive = true;
        loadPage(1n, () => alive);
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountAddress]);

    const globalPending = ledger.accrued > ledger.withdrawn ? ledger.accrued - ledger.withdrawn : 0n;

    const hasPrev = startId > 1n;
    const hasNext = startId + PAGE_SIZE <= count; // 下一页起始 id 仍在范围内

    const goPrev = () => {
        if (!hasPrev) return;
        const next = startId > PAGE_SIZE ? startId - PAGE_SIZE : 1n;
        loadPage(next);
    };

    const goNext = () => {
        if (!hasNext) return;
        loadPage(startId + PAGE_SIZE);
    };

    return (
        <Card title={t('title')} reload={refreshChannelList}>
            <div className="flex flex-col gap-4">
                <MetricList>
                    <Metric label={t('totalAccrued')}>
                        <span className="font-mono text-sm">{formatAmount(ledger.accrued, GreatCoinDecimals)} GLC</span>
                    </Metric>
                    <Metric label={t('totalWithdrawn')}>
                        <span className="font-mono text-sm text-fg-secondary">{formatAmount(ledger.withdrawn, GreatCoinDecimals)} GLC</span>
                    </Metric>
                    <Metric label={t('globalPending')}>
                        <span className="font-mono text-sm text-accent-cyan">{formatAmount(globalPending, GreatCoinDecimals)} GLC</span>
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
                            </tr>
                        </thead>
                        <tbody>
                            {channelList.length === 0 && (
                                <tr>
                                    <td colSpan={3} className="px-2 py-4 text-center text-fg-muted">
                                        {t('empty')}
                                    </td>
                                </tr>
                            )}
                            {channelList.map((item) => (
                                <tr
                                    key={item.id.toString()}
                                    className={cn('border-b border-white/[0.04] last:border-b-0 hover:bg-bg-overlay')}
                                >
                                    <td className="px-2 py-2 font-mono">#{item.id.toString()}</td>
                                    <td className="px-2 py-2">{item.name}</td>
                                    <td className="px-2 py-2">{address(item.chn)}</td>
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
