'use client';

import { useState, useRef } from 'react'
import { isAddress } from 'viem'
import { useTranslations } from 'next-intl'

import useScratchCard from '@/launch/hooks/contracts/ScratchCard'
import useScratchCardNFT from '@/launch/hooks/contracts/ScratchCardNFT'

import Card from '@/launch/components/card'
import CardStatusBadge, { getCardStatus } from '@/launch/scratchcard/components/CardStatusBadge'
import { GreatCoinDecimals, formatAmount } from '@/launch/hooks/globalVars'
import { chunkedAll } from '@/launch/scratchcard/lib/rpcChunk'
import { cn } from '@/lib/cn'
import { inputField } from '@/launch/components/inputStyles'

const inputCls = cn(inputField, 'flex-1');

const ID_CONCURRENCY = 8;   // tokenOfCreatorByIndex 有界并发
const BATCH_SIZE = 20;      // getCardOverviewBatch 链上 MAX_OVERVIEW_BATCH 上限（> 20 revert ErrorBatchTooLarge）

// 管理员视角：按 CREATOR 地址列出该发行人的「已暂停 / 已停止」刮刮卡 + 发行明细。
// active 卡在公开 Explore 上展示，这里过滤掉，只看需要运营关注的下架/停售卡。
export default function ScratchcardAdmin() {

    const t = useTranslations('Management.scratchcardAdmin');
    const creatorEl = useRef(null);

    const [rows, setRows] = useState([]);
    const [loaded, setLoaded] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    const { getCardOverviewBatch } = useScratchCard();
    const { balanceOfCardsByCreator, tokenOfCreatorByIndex } = useScratchCardNFT();

    const load = async () => {
        const creator = creatorEl.current?.value?.trim();
        if (!isAddress(creator)) return;

        setBusy(true);
        setError(null);
        try {
            const n = Number(await balanceOfCardsByCreator(creator));
            if (n === 0) {
                setRows([]);
                setLoaded(true);
                return;
            }

            // 1) 枚举该 creator 的全部 cardId（有界并发）
            const indices = Array.from({ length: n }, (_, i) => BigInt(i));
            const ids = await chunkedAll(indices, ID_CONCURRENCY, (i) => tokenOfCreatorByIndex(creator, i));

            // 2) 分批（≤20）拉 overview，避免触发链上 ErrorBatchTooLarge
            const batches = [];
            for (let i = 0; i < ids.length; i += BATCH_SIZE) batches.push(ids.slice(i, i + BATCH_SIZE));
            const overviewBatches = await chunkedAll(batches, 1, (b) => getCardOverviewBatch(b));
            const overviews = overviewBatches.flat();

            // 3) 仅保留 paused / stopped
            const filtered = overviews
                .map((ov) => ({
                    id: ov.card.tokenId,
                    name: ov.card.name,
                    status: getCardStatus(ov.card),
                    card: ov.card,
                    remaining: ov.remainingCards,
                    supply: ov.card.totalSupply,
                    price: ov.card.price,
                    createdAt: ov.card.createdAt,
                }))
                .filter((c) => c.status === 'paused' || c.status === 'stopped');

            setRows(filtered);
            setLoaded(true);
        } catch (e) {
            console.error(e);
            setError(e?.shortMessage || e?.message || 'Failed to load cards');
            setRows([]);
            setLoaded(true);
        } finally {
            setBusy(false);
        }
    };

    // card.price 链上存「整数枚」（合约内部按 10**decimals 缩放）；奖池币种为 GLC，
    // 故显示时按 GLC decimals 放大后格式化。
    const fmtPrice = (whole) => {
        try { return `${formatAmount(BigInt(whole ?? 0) * (10n ** BigInt(GreatCoinDecimals)), GreatCoinDecimals)} GLC`; }
        catch { return String(whole ?? '—'); }
    };

    return (
        <Card title={t('title')}>
            <div className="flex flex-col gap-4">
                <div className="flex flex-wrap gap-2">
                    <input
                        ref={creatorEl}
                        type="text"
                        placeholder={t('creatorPlaceholder')}
                        className={inputCls}
                    />
                    <button
                        type="button"
                        onClick={load}
                        disabled={busy}
                        className={cn(
                            'h-10 px-4 rounded-md text-sm border border-border-subtle bg-bg-base text-fg',
                            'hover:bg-bg-overlay transition-colors whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none'
                        )}
                    >
                        {t('loadCreator')}
                    </button>
                </div>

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
                            {(loaded && rows.length === 0) && (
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
