'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Grid3x3, List, Layers } from 'lucide-react';

import Card from '@/launch/components/card';
import { cn } from '@/lib/cn';

import useAddress from '@/launch/hooks/address';
import useScratchCard from '@/launch/hooks/contracts/ScratchCard';
import useScratchCardNFT from '@/launch/hooks/contracts/ScratchCardNFT';
import { ScratchCardPayCoins, formatAmount } from '@/launch/hooks/globalVars';

import CardArtwork from '@/launch/scratchcard/components/CardArtwork';
import CardStatusBadge, { getCardStatus } from '@/launch/scratchcard/components/CardStatusBadge';

import { chunkedAll } from '@/launch/scratchcard/lib/rpcChunk';

const BATCH_SIZE = 32;       // contract MAX_OVERVIEW_BATCH
const RPC_CONCURRENCY = 20;  // tokenByIndex fan-out limit (Alchemy free tier ≈ 25 cps)

/**
 * Browse all issued ScratchCards on this chain.
 *
 * MVP enumeration: `totalSupplyOfCards()` + `tokenByIndexOfCards(i)` × N, then
 * `getCardOverviewBatch` chunked to 32. Cheap for the issue counts expected on
 * testnet rollout. If the catalog grows past ~hundreds of cards, the follow-up
 * is to index `ScratchCardCreated` events into a paginated list (the event
 * already has `creator` indexed for that purpose).
 */
export default function ScratchCardExplore() {
    const { ScratchCardContractAddress, getTokenName, getTokenDecimals } = useAddress();
    const { totalSupplyOfCards, tokenByIndexOfCards } = useScratchCardNFT();
    const { getCardOverviewBatch } = useScratchCard();

    const [overviews, setOverviews] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    const [statusFilter, setStatusFilter] = useState('active');
    const [coinFilter, setCoinFilter] = useState('');
    const [view, setView] = useState('grid');
    const [sortBy, setSortBy] = useState('newest');

    const refresh = useCallback(async () => {
        if (!ScratchCardContractAddress) return;
        setLoading(true);
        setError(null);
        try {
            const total = await totalSupplyOfCards();
            const n = Number(total ?? 0n);
            if (n === 0) {
                setOverviews([]);
                return;
            }
            const indices = Array.from({ length: n }, (_, i) => BigInt(i));
            // tokenByIndexOfCards × N: bounded concurrency to avoid RPC throttling
            // when N grows. getCardOverviewBatch already coalesces in 32-item chunks
            // server-side; we still stagger those calls in serial batches so a
            // single explore load doesn't burst N/32 parallel requests.
            const ids = await chunkedAll(indices, RPC_CONCURRENCY, (i) => tokenByIndexOfCards(i));
            const chunks = [];
            for (let i = 0; i < ids.length; i += BATCH_SIZE) chunks.push(ids.slice(i, i + BATCH_SIZE));
            const results = await chunkedAll(chunks, RPC_CONCURRENCY, (c) => getCardOverviewBatch(c));
            setOverviews(results.flat());
        } catch (e) {
            console.error(e);
            setError(e?.shortMessage || e?.message || 'Failed to load cards');
            setOverviews([]);
        } finally {
            setLoading(false);
        }
    }, [ScratchCardContractAddress, totalSupplyOfCards, tokenByIndexOfCards, getCardOverviewBatch]);

    useEffect(() => { refresh(); /* eslint-disable-next-line */ }, [ScratchCardContractAddress]);

    const enriched = useMemo(() => overviews.map((ov) => {
        const card = ov.card;
        const status = getCardStatus(card);
        const coinName = getTokenName(card.payToken) || (card.isEth ? 'ETH' : 'USD');
        const decimals = getTokenDecimals(card.payToken) ?? 18;
        const totalAwardCount = (card.awards ?? []).reduce((acc, row) => acc + BigInt(Array.isArray(row) ? row[1] : row.count ?? 0), 0n);
        const winRate = card.quantity > 0n ? Number(totalAwardCount) / Number(card.quantity) : 0;
        const topPrize = (card.awards ?? []).reduce((m, row) => {
            const p = BigInt(Array.isArray(row) ? row[0] : row.prize ?? 0);
            return p > m ? p : m;
        }, 0n);
        return { ov, card, status, coinName, decimals, winRate, topPrize };
    }), [overviews, getTokenName, getTokenDecimals]);

    const coinOptions = useMemo(() => {
        const seen = new Set();
        for (const e of enriched) {
            if (e.coinName && ScratchCardPayCoins.includes(e.coinName)) seen.add(e.coinName);
        }
        return Array.from(seen);
    }, [enriched]);

    const filtered = useMemo(() => enriched.filter((e) => {
        if (statusFilter !== 'all' && e.status !== statusFilter) return false;
        if (coinFilter && e.coinName !== coinFilter) return false;
        return true;
    }), [enriched, statusFilter, coinFilter]);

    const sorted = useMemo(() => {
        const arr = [...filtered];
        switch (sortBy) {
            case 'price-asc':  arr.sort((a, b) => bigIntCmp(a.card.price, b.card.price)); break;
            case 'price-desc': arr.sort((a, b) => bigIntCmp(b.card.price, a.card.price)); break;
            case 'top-prize':  arr.sort((a, b) => bigIntCmp(b.topPrize,    a.topPrize));   break;
            case 'win-rate':   arr.sort((a, b) => b.winRate - a.winRate); break;
            case 'newest':
            default:           arr.sort((a, b) => bigIntCmp(b.card.createdAt ?? 0n, a.card.createdAt ?? 0n));
        }
        return arr;
    }, [filtered, sortBy]);

    if (!ScratchCardContractAddress) {
        return (
            <div className="py-2">
                <Card title="Explore ScratchCards">
                    <div className="py-8 text-center text-fg-secondary">
                        ScratchCard contract not configured for this chain yet.
                    </div>
                </Card>
            </div>
        );
    }

    return (
        <div className="py-2">
            <Card
                title="Explore ScratchCards"
                subTitle={`${sorted.length} of ${overviews.length}`}
                reload={refresh}
            >
                <div className="mb-4 flex items-center gap-2 flex-wrap">
                    <div className="inline-flex items-center gap-1">
                        {[
                            { v: 'active',  label: 'Active' },
                            { v: 'paused',  label: 'Paused' },
                            { v: 'stopped', label: 'Stopped' },
                            { v: 'all',     label: 'All' },
                        ].map(({ v, label }) => (
                            <button
                                key={v}
                                type="button"
                                onClick={() => setStatusFilter(v)}
                                className={cn(
                                    'px-2.5 py-1 rounded text-xs',
                                    statusFilter === v
                                        ? 'text-fg bg-bg-overlay shadow-[inset_0_0_0_1px_var(--border-subtle)]'
                                        : 'text-fg-secondary hover:text-fg hover:bg-bg-overlay/60'
                                )}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                    <select
                        value={coinFilter}
                        onChange={(e) => setCoinFilter(e.target.value)}
                        className="px-2 py-1 rounded text-xs bg-bg-overlay/50 border border-border-subtle text-fg-secondary"
                    >
                        <option value="">All coins</option>
                        {coinOptions.map((name) => (
                            <option key={name} value={name}>{name}</option>
                        ))}
                    </select>
                    <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}
                        className="px-2 py-1 rounded text-xs bg-bg-overlay/50 border border-border-subtle text-fg-secondary"
                    >
                        <option value="newest">Newest</option>
                        <option value="price-asc">Price ↑</option>
                        <option value="price-desc">Price ↓</option>
                        <option value="top-prize">Top prize</option>
                        <option value="win-rate">Overall win rate</option>
                    </select>
                    <div className="ml-auto inline-flex items-center gap-1">
                        <ViewToggle current={view} onChange={setView} />
                    </div>
                </div>

                {error && (
                    <div className="py-3 px-3 mb-3 text-xs text-warning bg-warning/10 border border-warning/30 rounded-md">
                        {error}
                    </div>
                )}
                {loading && overviews.length === 0 && (
                    <div className="py-12 text-center text-fg-muted text-sm">Loading…</div>
                )}
                {!loading && overviews.length === 0 && !error && <EmptyState />}
                {sorted.length > 0 && (
                    view === 'grid'
                        ? <GridView items={sorted} />
                        : <ListView items={sorted} />
                )}
                {sorted.length === 0 && overviews.length > 0 && !loading && (
                    <div className="py-10 text-center text-fg-muted text-sm">
                        No cards match the current filter.
                    </div>
                )}
            </Card>
        </div>
    );
}

function ViewToggle({ current, onChange }) {
    return (
        <div className="inline-flex items-center gap-1">
            {[
                { v: 'grid', icon: Grid3x3 },
                { v: 'list', icon: List },
            ].map(({ v, icon: Icon }) => (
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
                    title={v}
                >
                    <Icon size={14} />
                </button>
            ))}
        </div>
    );
}

function GridView({ items }) {
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {items.map((it) => <GridCard key={it.card.tokenId.toString()} {...it} />)}
        </div>
    );
}

function GridCard({ ov, card, status, coinName, decimals, winRate, topPrize }) {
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
                <CardArtwork card={card} coinName={coinName} formatAmount={fmt} />
            </div>
            <div className="px-4 pb-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">{card.name || `Card #${card.tokenId}`}</div>
                        <div className="text-[0.7rem] text-fg-muted font-mono">#{card.tokenId.toString()}</div>
                    </div>
                    <CardStatusBadge status={status} />
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                    <Stat label="Price" value={`${fmt(card.price)} ${coinName}`} />
                    <Stat label="Top prize" value={`${fmt(topPrize)} ${coinName}`} />
                    <Stat label="Remaining" value={ov.remainingCards.toString()} />
                    <Stat label="Win rate" value={`${(winRate * 100).toFixed(2)}%`} />
                </div>
                <div className="flex items-center justify-between mt-1">
                    <span className="text-xs text-fg-muted font-mono">
                        Pool · {fmt(ov.prizePool)} {coinName}
                    </span>
                    <ChevronRight size={14} className="text-fg-muted group-hover:text-accent-cyan transition-colors" />
                </div>
            </div>
        </Link>
    );
}

function ListView({ items }) {
    return (
        <div className="overflow-x-auto rounded-md border border-border-subtle">
            <table className="min-w-full text-sm">
                <thead>
                    <tr className="text-xs uppercase tracking-wider text-fg-muted bg-bg-overlay/40">
                        <th className="text-left px-3 py-2 font-medium">Card</th>
                        <th className="text-right px-3 py-2 font-medium">Price</th>
                        <th className="text-right px-3 py-2 font-medium">Top prize</th>
                        <th className="text-right px-3 py-2 font-medium">Remaining</th>
                        <th className="text-right px-3 py-2 font-medium">Win rate</th>
                        <th className="text-center px-3 py-2 font-medium">Status</th>
                        <th />
                    </tr>
                </thead>
                <tbody>
                    {items.map(({ ov, card, status, coinName, decimals, winRate, topPrize }) => {
                        const fmt = (units) => formatTok(units, decimals);
                        return (
                            <tr key={card.tokenId.toString()} className="border-t border-border-subtle/60 hover:bg-white/[0.02]">
                                <td className="px-3 py-2">
                                    <div className="font-medium truncate max-w-[12rem]">{card.name || `Card #${card.tokenId}`}</div>
                                    <div className="text-[0.7rem] text-fg-muted font-mono">#{card.tokenId.toString()}</div>
                                </td>
                                <td className="px-3 py-2 text-right font-mono">{fmt(card.price)} {coinName}</td>
                                <td className="px-3 py-2 text-right font-mono">{fmt(topPrize)} {coinName}</td>
                                <td className="px-3 py-2 text-right font-mono">{ov.remainingCards.toString()}</td>
                                <td className="px-3 py-2 text-right font-mono">{(winRate * 100).toFixed(2)}%</td>
                                <td className="px-3 py-2 text-center"><CardStatusBadge status={status} /></td>
                                <td className="px-3 py-2 text-right">
                                    <Link
                                        href={`/launch/scratchcard/card/?tokenId=${card.tokenId.toString()}`}
                                        className="inline-flex items-center gap-1 text-xs text-accent-cyan hover:underline"
                                    >
                                        Open <ChevronRight size={12} />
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

function EmptyState() {
    return (
        <div className="py-12 text-center">
            <Layers className="mx-auto mb-3 text-fg-muted" size={28} />
            <p className="text-sm text-fg-secondary">No scratch cards have been issued on this chain yet.</p>
            <p className="text-xs text-fg-muted mt-1">
                Be the first — head to{' '}
                <Link href="/launch/scratchcard/issue" className="underline hover:text-fg">Issue</Link>.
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

function formatTok(units, decimals) {
    if (units == null) return '—';
    try { return formatAmount(BigInt(units), decimals); } catch { return units.toString(); }
}
