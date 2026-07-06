'use client';

import { useState, useEffect, useCallback } from 'react'
import { useTranslations } from 'next-intl'

import useAddress from '@/launch/hooks/address'
import useScratchCard, { CardStatusFilter } from '@/launch/hooks/contracts/ScratchCard'

import Card from '@/launch/components/card'
import CardStatusBadge, { getCardStatus } from '@/launch/scratchcard/components/CardStatusBadge'
import { GreatCoinDecimals, formatAmount } from '@/launch/hooks/globalVars'
import { cn } from '@/lib/cn'

// 管理员视角：GLOBAL 列出全平台所有已 create 的「已暂停 / 已停止」刮刮卡（card-status-paged-query）。
// 经 getCardOverviewsByStatus(Paused/Stopped) 两趟服务端分页拼接——两档互斥（Paused=paused&&!stopped、
// Stopped=stopped），合起来即「非 active 全集」，无需去重。active 卡在公开 Explore 展示，这里不列。
export default function ScratchcardAdmin() {

    const t = useTranslations('Management.scratchcardAdmin');

    const [rows, setRows] = useState([]);
    const [loaded, setLoaded] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    const { ScratchCardContractAddress } = useAddress();
    const { listCardOverviewsByStatus } = useScratchCard();

    const load = useCallback(async () => {
        if (!ScratchCardContractAddress) return;

        setBusy(true);
        setError(null);
        try {
            // 两趟全局分页（各翻至 nextCursor >= totalCards() 耗尽），互斥拼接。
            const [paused, stopped] = await Promise.all([
                listCardOverviewsByStatus(CardStatusFilter.Paused),
                listCardOverviewsByStatus(CardStatusFilter.Stopped),
            ]);

            const mapped = [...paused, ...stopped].map((ov) => ({
                id: ov.card.tokenId,
                name: ov.card.name,
                status: getCardStatus(ov.card),
                card: ov.card,
                remaining: ov.remainingCards,
                supply: ov.card.totalSupply,
                price: ov.card.price,
                createdAt: ov.card.createdAt,
            }));

            setRows(mapped);
            setLoaded(true);
        } catch (e) {
            console.error(e);
            setError(e?.shortMessage || e?.message || 'Failed to load cards');
            setRows([]);
            setLoaded(true);
        } finally {
            setBusy(false);
        }
    }, [ScratchCardContractAddress, listCardOverviewsByStatus]);

    // 进页即全局加载；reload 按钮（Card.reload）手动刷新。
    useEffect(() => { load(); /* eslint-disable-next-line */ }, [ScratchCardContractAddress]);

    // card.price 链上存「整数枚」（合约内部按 10**decimals 缩放）；奖池币种为 GLC，
    // 故显示时按 GLC decimals 放大后格式化。
    const fmtPrice = (whole) => {
        try { return `${formatAmount(BigInt(whole ?? 0) * (10n ** BigInt(GreatCoinDecimals)), GreatCoinDecimals)} GLC`; }
        catch { return String(whole ?? '—'); }
    };

    return (
        <Card title={t('title')} reload={load}>
            <div className="flex flex-col gap-4">
                {error && (
                    <div className="py-3 px-3 text-xs text-warning bg-warning/10 border border-warning/30 rounded-md">
                        {error}
                    </div>
                )}

                <div className="overflow-x-auto -mx-1">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-border-subtle">
                                <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">{t('colId')}</th>
                                <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">{t('colName')}</th>
                                <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">{t('colStatus')}</th>
                                <th className="text-right text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">{t('colRemaining')}</th>
                                <th className="text-right text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">{t('colSupply')}</th>
                                <th className="text-right text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">{t('colPrice')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(loaded && !busy && rows.length === 0) && (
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
                                    <td className="px-2 py-2"><CardStatusBadge status={item.status} /></td>
                                    <td className="px-2 py-2 font-mono text-right">{item.remaining.toString()}</td>
                                    <td className="px-2 py-2 font-mono text-right">{item.supply.toString()}</td>
                                    <td className="px-2 py-2 font-mono text-right">{fmtPrice(item.price)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </Card>
    );
}
