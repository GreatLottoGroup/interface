'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAccount } from 'wagmi';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { ChevronRight, Layers } from 'lucide-react';

import Card from '@/launch/components/card';
import { cn } from '@/lib/cn';

import useAddress from '@/launch/hooks/address';
import useScratchCard from '@/launch/hooks/contracts/ScratchCard';
import useScratchCardNFT from '@/launch/hooks/contracts/ScratchCardNFT';
import { formatAmount, formatWholeToken } from '@/launch/hooks/globalVars';

import CardSvgImage from '@/launch/scratchcard/components/CardSvgImage';
import CardStatusBadge, { getCardStatus } from '@/launch/scratchcard/components/CardStatusBadge';
import { deriveCardStats } from '@/launch/scratchcard/lib/cardStats';
import { chunkedAll } from '@/launch/scratchcard/lib/rpcChunk';

import ViewToggle from '@/launch/components/collection/ViewToggle';
import CollectionView, { DEFAULT_GRID } from '@/launch/components/collection/CollectionView';

const BATCH_SIZE = 20; // contract MAX_OVERVIEW_BATCH
const BATCH_CONCURRENCY = 4; // keep batch reads under free RPC tier rate limits

export default function ScratchCardManage() {
    const t = useTranslations('ScratchCard');
    const { address: accountAddress, isConnected } = useAccount();
    const { ScratchCardContractAddress, ScratchCardNFTContractAddress, getTokenName, getTokenDecimals } = useAddress();

    const { listCreatorCardIds } = useScratchCardNFT();
    const { getCardOverviewBatch } = useScratchCard();

    const [overviews, setOverviews] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [view, setView] = useState('grid');

    const refresh = useCallback(async () => {
        if (!accountAddress || !ScratchCardContractAddress || !ScratchCardNFTContractAddress) return;
        setLoading(true);
        setError(null);
        try {
            const ids = await listCreatorCardIds(accountAddress);
            if (!ids.length) {
                setOverviews([]);
                return;
            }
            // Chunk into BATCH_SIZE because contract reverts when length > 20
            const chunks = [];
            for (let i = 0; i < ids.length; i += BATCH_SIZE) {
                chunks.push(ids.slice(i, i + BATCH_SIZE));
            }
            // Bounded fan-out: a creator with many cards yields many batch reads;
            // chunkedAll caps in-flight calls so we don't trip free-tier RPC limits.
            const results = await chunkedAll(chunks, BATCH_CONCURRENCY, (c) => getCardOverviewBatch(c));
            setOverviews(results.flat());
        } catch (e) {
            console.error(e);
            setError(e?.message || t('manage.loadFailed'));
            setOverviews([]);
        } finally {
            setLoading(false);
        }
    }, [accountAddress, ScratchCardContractAddress, ScratchCardNFTContractAddress, listCreatorCardIds, getCardOverviewBatch, t]);

    // Refetch on account or chain change. We intentionally omit `refresh` from
    // deps because the underlying hook returns (listCreatorCardIds /
    // getCardOverviewBatch) are not memoized and would cause an infinite render
    // loop. Including both contract addresses covers chain-switch scenarios.
    useEffect(() => {
        refresh();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountAddress, ScratchCardContractAddress, ScratchCardNFTContractAddress]);

    if (!ScratchCardContractAddress) {
        return (
            <div className="py-2">
                <Card title={t('manage.pageTitle')}>
                    <div className="py-8 text-center text-fg-secondary">{t('manage.contractNotConfigured')}</div>
                </Card>
            </div>
        );
    }

    if (!isConnected) {
        return (
            <div className="py-2">
                <Card title={t('manage.pageTitle')}>
                    <div className="py-8 text-center text-fg-secondary">{t('manage.connectWallet')}</div>
                </Card>
            </div>
        );
    }

    return (
        <div className="py-2">
            <Card
                title={t('manage.pageTitle')}
                subTitle={t('manage.subtitleCount', { n: overviews.length })}
                reload={refresh}
            >
                {loading && overviews.length === 0 && (
                    <div className="py-12 text-center text-fg-muted text-sm">{t('manage.loading')}</div>
                )}
                {!loading && overviews.length === 0 && !error && (
                    <div className="py-12 text-center">
                        <Layers className="mx-auto mb-3 text-fg-muted" size={28} />
                        <p className="text-sm text-fg-secondary">{t('manage.emptyTitle')}</p>
                        <p className="text-xs text-fg-muted mt-1">
                            {t.rich('manage.emptyHint', {
                                link: (chunks) => (<Link href="/launch/scratchcard/mint-card" className="underline hover:text-fg">{chunks}</Link>),
                            })}
                        </p>
                    </div>
                )}
                {error && (
                    <div className="py-3 px-3 mb-3 text-xs text-warning bg-warning/10 border border-warning/30 rounded-md">
                        {error}
                    </div>
                )}
                {overviews.length > 0 && (
                    <>
                        <div className="mb-4 flex items-center justify-end">
                            <ViewToggle
                                current={view}
                                onChange={setView}
                                gridTitle={t('explore.viewGrid')}
                                listTitle={t('explore.viewList')}
                            />
                        </div>
                        <CollectionView
                            items={overviews}
                            view={view}
                            pageSize={20}
                            gridClassName={DEFAULT_GRID}
                            keyOf={(ov) => ov.card.tokenId.toString()}
                            renderGridItem={(ov) => (
                                <CardListItem
                                    t={t}
                                    overview={ov}
                                    getTokenName={getTokenName}
                                    getTokenDecimals={getTokenDecimals}
                                />
                            )}
                            renderList={(rows) => (
                                <CardTable
                                    t={t}
                                    items={rows}
                                    getTokenName={getTokenName}
                                    getTokenDecimals={getTokenDecimals}
                                />
                            )}
                        />
                    </>
                )}
            </Card>
        </div>
    );
}

function CardListItem({ t, overview, getTokenName, getTokenDecimals }) {
    const card = overview.card;
    const tokenId = card.tokenId;
    const coinName = getTokenName(card?.payToken) || 'USD';
    const decimals = getTokenDecimals(card?.payToken) ?? 18;
    // wei formatter — ONLY for genuine wei amounts (prizePool). card.price is a whole-token
    // integer and MUST use formatWholeToken (see globalVars).
    const formatTok = (units) => {
        if (units == null) return '—';
        try { return formatAmount(BigInt(units), decimals); } catch { return units.toString(); }
    };

    const { sold, pending, drawn, buyable } = deriveCardStats(card, overview);
    const status = getCardStatus(card);

    return (
        <Link
            href={`/launch/scratchcard/manage-cards/detail/?tokenId=${tokenId.toString()}`}
            className={cn(
                'group rounded-lg border border-border-subtle bg-white/[0.02]',
                'hover:border-accent-cyan/30 hover:bg-white/[0.04]',
                'transition-all overflow-hidden flex flex-col',
            )}
        >
            <div className="p-3 pb-2">
                <CardSvgImage tokenId={tokenId} />
            </div>
            <div className="px-4 pb-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">{card.name || t('explore.cardFallback', { tokenId })}</div>
                        <div className="text-[0.7rem] text-fg-muted font-mono">#{tokenId.toString()}</div>
                    </div>
                    <CardStatusBadge status={status} />
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                    <Stat label={t('manage.statPrice')}   value={`${formatWholeToken(card.price)} ${coinName}`} />
                    <Stat label={t('manage.statTotal')}   value={card.quantity.toString()} />
                    <Stat label={t('manage.statSold')}    value={sold.toString()} />
                    <Stat label={t('manage.statBuyable')} value={buyable.toString()} />
                    <Stat label={t('manage.statDrawn')}   value={drawn.toString()} />
                    <Stat label={t('manage.statPending')} value={pending.toString()} highlight={pending > 0n ? 'warning' : null} />
                </div>
                <div className="flex items-center justify-between mt-1">
                    <span className="text-xs text-fg-muted font-mono">
                        {t('manage.statPool')} · {formatTok(overview.prizePool)} {coinName}
                    </span>
                    <ChevronRight size={14} className="text-fg-muted group-hover:text-accent-cyan transition-colors" />
                </div>
            </div>
        </Link>
    );
}

// LIST view: a real table with a leading NFT thumbnail column and full issuer stats.
function CardTable({ t, items, getTokenName, getTokenDecimals }) {
    return (
        <div className="overflow-x-auto rounded-md border border-border-subtle">
            <table className="min-w-full text-sm">
                <thead>
                    <tr className="text-xs uppercase tracking-wider text-fg-muted bg-bg-overlay/40">
                        <th className="text-left px-3 py-2 font-medium">{t('explore.headerCard')}</th>
                        <th className="text-right px-3 py-2 font-medium">{t('manage.statPrice')}</th>
                        <th className="text-right px-3 py-2 font-medium">{t('manage.headerSoldTotal')}</th>
                        <th className="text-right px-3 py-2 font-medium">{t('explore.headerRemaining')}</th>
                        <th className="text-right px-3 py-2 font-medium">{t('manage.statDrawn')}</th>
                        <th className="text-right px-3 py-2 font-medium">{t('manage.statPending')}</th>
                        <th className="text-right px-3 py-2 font-medium">{t('manage.statPool')}</th>
                        <th className="text-center px-3 py-2 font-medium">{t('explore.headerStatus')}</th>
                        <th className="text-right px-3 py-2 font-medium">{t('manage.headerManage')}</th>
                    </tr>
                </thead>
                <tbody>
                    {items.map((overview) => (
                        <CardTableRow
                            key={overview.card.tokenId.toString()}
                            t={t}
                            overview={overview}
                            getTokenName={getTokenName}
                            getTokenDecimals={getTokenDecimals}
                        />
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function CardTableRow({ t, overview, getTokenName, getTokenDecimals }) {
    const card = overview.card;
    const tokenId = card.tokenId;
    const coinName = getTokenName(card?.payToken) || 'USD';
    const decimals = getTokenDecimals(card?.payToken) ?? 18;
    // wei formatter — ONLY for genuine wei amounts (prizePool). card.price is a whole-token
    // integer and MUST use formatWholeToken (see globalVars).
    const formatTok = (units) => {
        if (units == null) return '—';
        try { return formatAmount(BigInt(units), decimals); } catch { return units.toString(); }
    };

    const { sold, quantity, pending, drawn, buyable } = deriveCardStats(card, overview);
    const status = getCardStatus(card);

    return (
        <tr className="border-t border-border-subtle/60 hover:bg-white/[0.02]">
            <td className="px-3 py-2">
                <div className="flex items-center gap-3">
                    <div className="w-16 shrink-0">
                        <CardSvgImage tokenId={tokenId} />
                    </div>
                    <div className="min-w-0">
                        <div className="font-medium truncate max-w-[12rem]">{card.name || t('explore.cardFallback', { tokenId })}</div>
                        <div className="text-[0.7rem] text-fg-muted font-mono">#{tokenId.toString()}</div>
                    </div>
                </div>
            </td>
            <td className="px-3 py-2 text-right font-mono">{formatWholeToken(card.price)} {coinName}</td>
            <td className="px-3 py-2 text-right font-mono">{formatWholeToken(sold)} / {formatWholeToken(quantity)}</td>
            <td className="px-3 py-2 text-right font-mono">{formatWholeToken(buyable)}</td>
            <td className="px-3 py-2 text-right font-mono">{formatWholeToken(drawn)}</td>
            <td className={cn('px-3 py-2 text-right font-mono', pending > 0n ? 'text-warning' : 'text-fg-secondary')}>
                {formatWholeToken(pending)}
            </td>
            <td className="px-3 py-2 text-right font-mono">{formatTok(overview.prizePool)} {coinName}</td>
            <td className="px-3 py-2 text-center"><CardStatusBadge status={status} /></td>
            <td className="px-3 py-2 text-right">
                <Link
                    href={`/launch/scratchcard/manage-cards/detail/?tokenId=${tokenId.toString()}`}
                    className="inline-flex items-center gap-1 text-xs text-accent-cyan hover:underline"
                >
                    {t('manage.headerManage')} <ChevronRight size={12} />
                </Link>
            </td>
        </tr>
    );
}

function Stat({ label, value, highlight }) {
    return (
        <div className="flex items-center justify-between gap-2">
            <span className="text-fg-muted">{label}</span>
            <span className={cn('font-mono',
                highlight === 'warning' && 'text-warning',
                highlight === 'success' && 'text-success',
                !highlight && 'text-fg-secondary',
            )}>
                {value}
            </span>
        </div>
    );
}
