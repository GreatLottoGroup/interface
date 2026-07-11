'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ChevronRight, Grid3x3, List, Layers } from 'lucide-react';

import Card from '@/launch/components/card';
import { cn } from '@/lib/cn';
import { selectBase } from '@/launch/components/inputStyles';

import useAddress from '@/launch/hooks/address';
import useScratchCard, { CardStatusFilter } from '@/launch/hooks/contracts/ScratchCard';
import useScratchCardNFT from '@/launch/hooks/contracts/ScratchCardNFT';
import { formatAmount, formatWholeToken } from '@/launch/hooks/globalVars';

import CardSvgImage from '@/launch/scratchcard/components/CardSvgImage';
import CardStatusBadge, { getCardStatus } from '@/launch/scratchcard/components/CardStatusBadge';

import { chunkedAll } from '@/launch/scratchcard/lib/rpcChunk';
import useMounted from '@/launch/hooks/useMounted';

const RPC_CONCURRENCY = 20;  // SVG fan-out limit (Alchemy free tier ≈ 25 cps)

/**
 * Browse all issued ScratchCards on this chain.
 *
 * Data source: server-side `getCardOverviewsByStatus(Active, …)` paged to exhaustion
 * (via listCardOverviewsByStatus). The contract enumerates ALL created cards (registered
 * at create, never removed), so newly-issued unsold cards appear and sold-out-but-active
 * cards stay — the old `totalSupplyOfCards`/`tokenByIndexOfCards` + client-side active
 * filter missed both. Cheap for the issue counts expected on testnet rollout; if the
 * catalog grows past ~hundreds of cards, the follow-up is to index `ScratchCardCreated`
 * events into a paginated list (the event already has `creator` indexed for that purpose).
 */
export default function ScratchCardExplore() {
    const t = useTranslations('ScratchCard');
    // Chain-independent until mounted: the !ScratchCardContractAddress guard below is chain-
    // dependent and would mismatch the default-chain SSR vs the client's persisted chain.
    const mounted = useMounted();
    const { ScratchCardContractAddress, getTokenName, getTokenDecimals } = useAddress();
    const { getNftSVG } = useScratchCardNFT();
    const { listCardOverviewsByStatus } = useScratchCard();

    const [overviews, setOverviews] = useState([]);
    // tokenId string -> data:image/svg+xml;base64 URI (on-chain SVG, bulk-fetched)
    const [svgById, setSvgById] = useState({});
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    const [view, setView] = useState('grid');
    const [sortBy, setSortBy] = useState('newest');

    const refresh = useCallback(async () => {
        if (!ScratchCardContractAddress) return;
        setLoading(true);
        setError(null);
        try {
            // Server-side by-status paging: pull ALL Active cards (paged to exhaustion,
            // termination governed by nextCursor — see listCardOverviewsByStatus). Returns
            // full CardOverview[] directly, so no separate tokenByIndex + getCardOverviewBatch.
            const results = await listCardOverviewsByStatus(CardStatusFilter.Active);
            setOverviews(results);
            if (results.length === 0) return;
            const ids = results.map((ov) => ov.card.tokenId);
            // Bulk-fetch on-chain SVGs with bounded concurrency, then pass each
            // data-URI down as a prop so per-card <CardSvgImage> doesn't burst N
            // parallel tokenURI reads on a large catalog.
            try {
                // Per-item resilient: a single bad/unrenderable tokenURI degrades
                // only that one card (→ placeholder), not the whole grid.
                const svgs = await chunkedAll(ids, RPC_CONCURRENCY, async (id) => {
                    try { return await getNftSVG(id); } catch { return null; }
                });
                const map = {};
                ids.forEach((id, i) => {
                    const svg = svgs[i];
                    if (svg) map[id.toString()] = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
                });
                setSvgById(map);
            } catch { /* artwork is non-critical; leave placeholders */ }
        } catch (e) {
            console.error(e);
            setError(e?.shortMessage || e?.message || 'Failed to load cards');
            setOverviews([]);
        } finally {
            setLoading(false);
        }
    }, [ScratchCardContractAddress, listCardOverviewsByStatus, getNftSVG]);

    useEffect(() => { refresh(); /* eslint-disable-next-line */ }, [ScratchCardContractAddress]);

    const enriched = useMemo(() => overviews.map((ov) => {
        const card = ov.card;
        const status = getCardStatus(card);
        const coinName = getTokenName(card.payToken) || 'USD';
        const decimals = getTokenDecimals(card.payToken) ?? 18;
        const totalAwardCount = (card.awards ?? []).reduce((acc, row) => acc + BigInt(Array.isArray(row) ? row[1] : row.count ?? 0), 0n);
        const winRate = card.quantity > 0n ? Number(totalAwardCount) / Number(card.quantity) : 0;
        const topPrize = (card.awards ?? []).reduce((m, row) => {
            const p = BigInt(Array.isArray(row) ? row[0] : row.prize ?? 0);
            return p > m ? p : m;
        }, 0n);
        return { ov, card, status, coinName, decimals, winRate, topPrize };
    }), [overviews, getTokenName, getTokenDecimals]);

    // Explore 只展示 Active 卡：服务端 getCardOverviewsByStatus(Active,…) 已保证，无需再客户端 filter
    // （design D4）。全局排序作用于翻完的全集。暂停/停止卡的列表在管理界面；币种筛选已移除。
    const sorted = useMemo(() => {
        const arr = [...enriched];
        switch (sortBy) {
            case 'price-asc':  arr.sort((a, b) => bigIntCmp(a.card.price, b.card.price)); break;
            case 'price-desc': arr.sort((a, b) => bigIntCmp(b.card.price, a.card.price)); break;
            case 'top-prize':  arr.sort((a, b) => bigIntCmp(b.topPrize,    a.topPrize));   break;
            case 'win-rate':   arr.sort((a, b) => b.winRate - a.winRate); break;
            case 'newest':
            default:           arr.sort((a, b) => bigIntCmp(b.card.createdAt ?? 0n, a.card.createdAt ?? 0n));
        }
        return arr;
    }, [enriched, sortBy]);

    // Chain-independent placeholder until mounted (avoids SSR/client chain-split hydration mismatch).
    if (!mounted || !ScratchCardContractAddress) {
        return (
            <div className="py-2">
                <Card title={t('explore.pageTitle')}>
                    <div className="py-8 text-center text-fg-secondary">
                        {mounted ? t('explore.contractNotConfigured') : t('explore.loading')}
                    </div>
                </Card>
            </div>
        );
    }

    return (
        <div className="py-2">
            <Card
                title={t('explore.pageTitle')}
                subTitle={t('explore.subtitleCount', { shown: sorted.length, total: overviews.length })}
                reload={refresh}
            >
                <div className="mb-4 flex items-center gap-2 flex-wrap">
                    <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}
                        className={cn(selectBase, 'px-2 py-1 text-xs')}
                    >
                        <option value="newest">{t('explore.sortNewest')}</option>
                        <option value="price-asc">{t('explore.sortPriceAsc')}</option>
                        <option value="price-desc">{t('explore.sortPriceDesc')}</option>
                        <option value="top-prize">{t('explore.sortTopPrize')}</option>
                        <option value="win-rate">{t('explore.sortWinRate')}</option>
                    </select>
                    <div className="ml-auto inline-flex items-center gap-1">
                        <ViewToggle current={view} onChange={setView} t={t} />
                    </div>
                </div>

                {error && (
                    <div className="py-3 px-3 mb-3 text-xs text-warning bg-warning/10 border border-warning/30 rounded-md">
                        {error}
                    </div>
                )}
                {loading && overviews.length === 0 && (
                    <div className="py-12 text-center text-fg-muted text-sm">{t('explore.loading')}</div>
                )}
                {!loading && overviews.length === 0 && !error && <EmptyState t={t} />}
                {sorted.length > 0 && (
                    view === 'grid'
                        ? <GridView items={sorted} t={t} svgById={svgById} />
                        : <ListView items={sorted} t={t} />
                )}
            </Card>
        </div>
    );
}

function ViewToggle({ current, onChange, t }) {
    return (
        <div className="inline-flex items-center gap-1">
            {[
                { v: 'grid', icon: Grid3x3, title: t('explore.viewGrid') },
                { v: 'list', icon: List,    title: t('explore.viewList') },
            ].map(({ v, icon: Icon, title }) => (
                <button
                    key={v}
                    type="button"
                    onClick={() => onChange(v)}
                    className={cn(
                        'p-1.5 rounded',
                        current === v
                            ? 'text-fg bg-bg-overlay shadow-[inset_0_0_0_1px_var(--border-subtle)]'
                            : 'text-fg-muted hover:text-fg hover:bg-bg-overlay/60'
                    )}
                    title={title}
                >
                    <Icon size={14} />
                </button>
            ))}
        </div>
    );
}

function GridView({ items, t, svgById }) {
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {items.map((it) => (
                <GridCard key={it.card.tokenId.toString()} t={t} svgSrc={svgById?.[it.card.tokenId.toString()]} {...it} />
            ))}
        </div>
    );
}

function GridCard({ ov, card, status, coinName, decimals, winRate, topPrize, t, svgSrc }) {
    const fmt = (units) => formatTok(units, decimals);
    return (
        <Link
            href={`/launch/scratchcard/card/?tokenId=${card.tokenId.toString()}`}
            className={cn(
                'group rounded-lg border border-border-subtle bg-white/[0.02]',
                'hover:border-accent-cyan/30 hover:bg-white/[0.04]',
                'transition-all overflow-hidden flex flex-col',
            )}
        >
            <div className="p-3 pb-2">
                <CardSvgImage tokenId={card.tokenId} src={svgSrc} />
            </div>
            <div className="px-4 pb-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">{card.name || t('explore.cardFallback', { tokenId: card.tokenId })}</div>
                        <div className="text-[0.7rem] text-fg-muted font-mono">#{card.tokenId.toString()}</div>
                    </div>
                    <CardStatusBadge status={status} />
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                    <Stat label={t('explore.statPrice')}     value={`${formatWholeToken(card.price)} ${coinName}`} />
                    <Stat label={t('explore.statTopPrize')}  value={`${formatWholeToken(topPrize)} ${coinName}`} />
                    <Stat label={t('explore.statRemaining')} value={ov.remainingCards.toString()} />
                    <Stat label={t('explore.statWinRate')}   value={`${(winRate * 100).toFixed(2)}%`} />
                </div>
                <div className="flex items-center justify-between mt-1">
                    <span className="text-xs text-fg-muted font-mono">
                        {t('explore.statPool')} · {fmt(ov.prizePool)} {coinName}
                    </span>
                    <ChevronRight size={14} className="text-fg-muted group-hover:text-accent-cyan transition-colors" />
                </div>
            </div>
        </Link>
    );
}

function ListView({ items, t }) {
    return (
        <div className="overflow-x-auto rounded-md border border-border-subtle">
            <table className="min-w-full text-sm">
                <thead>
                    <tr className="text-xs uppercase tracking-wider text-fg-muted bg-bg-overlay/40">
                        <th className="text-left px-3 py-2 font-medium">{t('explore.headerCard')}</th>
                        <th className="text-right px-3 py-2 font-medium">{t('explore.headerPrice')}</th>
                        <th className="text-right px-3 py-2 font-medium">{t('explore.headerTopPrize')}</th>
                        <th className="text-right px-3 py-2 font-medium">{t('explore.headerRemaining')}</th>
                        <th className="text-right px-3 py-2 font-medium">{t('explore.headerWinRate')}</th>
                        <th className="text-center px-3 py-2 font-medium">{t('explore.headerStatus')}</th>
                        <th />
                    </tr>
                </thead>
                <tbody>
                    {items.map(({ ov, card, status, coinName, decimals, winRate, topPrize }) => {
                        const fmt = (units) => formatTok(units, decimals);
                        return (
                            <tr key={card.tokenId.toString()} className="border-t border-border-subtle/60 hover:bg-white/[0.02]">
                                <td className="px-3 py-2">
                                    <div className="font-medium truncate max-w-[12rem]">{card.name || t('explore.cardFallback', { tokenId: card.tokenId })}</div>
                                    <div className="text-[0.7rem] text-fg-muted font-mono">#{card.tokenId.toString()}</div>
                                </td>
                                <td className="px-3 py-2 text-right font-mono">{formatWholeToken(card.price)} {coinName}</td>
                                <td className="px-3 py-2 text-right font-mono">{formatWholeToken(topPrize)} {coinName}</td>
                                <td className="px-3 py-2 text-right font-mono">{ov.remainingCards.toString()}</td>
                                <td className="px-3 py-2 text-right font-mono">{(winRate * 100).toFixed(2)}%</td>
                                <td className="px-3 py-2 text-center"><CardStatusBadge status={status} /></td>
                                <td className="px-3 py-2 text-right">
                                    <Link
                                        href={`/launch/scratchcard/card/?tokenId=${card.tokenId.toString()}`}
                                        className="inline-flex items-center gap-1 text-xs text-accent-cyan hover:underline"
                                    >
                                        {t('explore.tableOpen')} <ChevronRight size={12} />
                                    </Link>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}

function EmptyState({ t }) {
    return (
        <div className="py-12 text-center">
            <Layers className="mx-auto mb-3 text-fg-muted" size={28} />
            <p className="text-sm text-fg-secondary">{t('explore.emptyTitle')}</p>
            <p className="text-xs text-fg-muted mt-1">
                {t.rich('explore.emptyHint', {
                    link: (chunks) => (
                        <Link href="/launch/scratchcard/mint-card" className="underline hover:text-fg">{chunks}</Link>
                    ),
                })}
            </p>
        </div>
    );
}

function Stat({ label, value }) {
    return (
        <div className="flex items-center justify-between gap-2">
            <span className="text-fg-muted">{label}</span>
            <span className="font-mono text-fg-secondary">{value}</span>
        </div>
    );
}

function bigIntCmp(a, b) {
    const ba = typeof a === 'bigint' ? a : BigInt(a ?? 0);
    const bb = typeof b === 'bigint' ? b : BigInt(b ?? 0);
    if (ba < bb) return -1;
    if (ba > bb) return 1;
    return 0;
}

// wei formatter — ONLY for genuine wei amounts (prizePool). card.price / top-prize are
// whole-token integers and MUST use formatWholeToken (see globalVars).
function formatTok(units, decimals) {
    if (units == null) return '—';
    try { return formatAmount(BigInt(units), decimals); } catch { return units.toString(); }
}
