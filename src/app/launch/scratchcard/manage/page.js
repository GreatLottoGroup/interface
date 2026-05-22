'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAccount } from 'wagmi';
import Link from 'next/link';
import { ChevronRight, Layers } from 'lucide-react';

import Card from '@/launch/components/card';
import { cn } from '@/lib/cn';

import useAddress from '@/launch/hooks/address';
import useScratchCard from '@/launch/hooks/contracts/ScratchCard';
import useScratchCardNFT from '@/launch/hooks/contracts/ScratchCardNFT';
import { formatAmount } from '@/launch/hooks/globalVars';

import CardArtwork from '@/launch/scratchcard/components/CardArtwork';
import CardStatusBadge, { getCardStatus } from '@/launch/scratchcard/components/CardStatusBadge';
import { deriveCardStats } from '@/launch/scratchcard/lib/cardStats';

const BATCH_SIZE = 32; // contract MAX_OVERVIEW_BATCH

export default function ScratchCardManage() {
    const { address: accountAddress, isConnected } = useAccount();
    const { ScratchCardContractAddress, ScratchCardNFTContractAddress, getTokenName, getTokenDecimals } = useAddress();

    const { listCreatorCardIds } = useScratchCardNFT();
    const { getCardOverviewBatch } = useScratchCard();

    const [overviews, setOverviews] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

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
            // Chunk into BATCH_SIZE because contract reverts when length > 32
            const chunks = [];
            for (let i = 0; i < ids.length; i += BATCH_SIZE) {
                chunks.push(ids.slice(i, i + BATCH_SIZE));
            }
            const results = await Promise.all(chunks.map((c) => getCardOverviewBatch(c)));
            setOverviews(results.flat());
        } catch (e) {
            console.error(e);
            setError(e?.message || 'Failed to load cards');
            setOverviews([]);
        } finally {
            setLoading(false);
        }
    }, [accountAddress, ScratchCardContractAddress, ScratchCardNFTContractAddress, listCreatorCardIds, getCardOverviewBatch]);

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
                <Card title="Manage your ScratchCards">
                    <div className="py-8 text-center text-fg-secondary">
                        ScratchCard contract not configured for this chain yet.
                    </div>
                </Card>
            </div>
        );
    }

    if (!isConnected) {
        return (
            <div className="py-2">
                <Card title="Manage your ScratchCards">
                    <div className="py-8 text-center text-fg-secondary">
                        Connect your wallet to see cards you have issued.
                    </div>
                </Card>
            </div>
        );
    }

    return (
        <div className="py-2">
            <Card
                title="Manage your ScratchCards"
                subTitle={`${overviews.length} card${overviews.length === 1 ? '' : 's'} issued`}
                reload={refresh}
            >
                {loading && overviews.length === 0 && (
                    <div className="py-12 text-center text-fg-muted text-sm">Loading…</div>
                )}
                {!loading && overviews.length === 0 && !error && (
                    <div className="py-12 text-center">
                        <Layers className="mx-auto mb-3 text-fg-muted" size={28} />
                        <p className="text-sm text-fg-secondary">You haven&apos;t issued any cards yet.</p>
                        <p className="text-xs text-fg-muted mt-1">
                            Head to <Link href="/launch/scratchcard/issue" className="underline hover:text-fg">Issue</Link> to create your first card.
                        </p>
                    </div>
                )}
                {error && (
                    <div className="py-3 px-3 mb-3 text-xs text-warning bg-warning/10 border border-warning/30 rounded-md">
                        {error}
                    </div>
                )}
                {overviews.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {overviews.map((ov, i) => (
                            <CardListItem
                                key={ov.card.tokenId.toString() + ':' + i}
                                overview={ov}
                                getTokenName={getTokenName}
                                getTokenDecimals={getTokenDecimals}
                            />
                        ))}
                    </div>
                )}
            </Card>
        </div>
    );
}

function CardListItem({ overview, getTokenName, getTokenDecimals }) {
    const card = overview.card;
    const tokenId = card.tokenId;
    const coinName = getTokenName(card?.payToken) || (card.isEth ? 'ETH' : 'USD');
    const decimals = getTokenDecimals(card?.payToken) ?? 18;
    const formatTok = (units) => {
        if (units == null) return '—';
        try { return formatAmount(BigInt(units), decimals); } catch { return units.toString(); }
    };

    const { sold, pending, drawn, buyable } = deriveCardStats(card, overview);
    const status = getCardStatus(card);

    return (
        <Link
            href={`/launch/scratchcard/manage/detail/?tokenId=${tokenId.toString()}`}
            className={cn(
                'group rounded-lg border border-border-subtle bg-white/[0.02]',
                'hover:border-accent-cyan/30 hover:bg-white/[0.04]',
                'transition-all overflow-hidden flex flex-col',
            )}
        >
            <div className="p-3 pb-2">
                <CardArtwork card={card} coinName={coinName} formatAmount={formatTok} />
            </div>
            <div className="px-4 pb-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">{card.name || `Card #${tokenId.toString()}`}</div>
                        <div className="text-[0.7rem] text-fg-muted font-mono">#{tokenId.toString()}</div>
                    </div>
                    <CardStatusBadge status={status} />
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                    <Stat label="Price" value={`${formatTok(card.price)} ${coinName}`} />
                    <Stat label="Total" value={card.quantity.toString()} />
                    <Stat label="Sold (held)" value={sold.toString()} />
                    <Stat label="Buyable" value={buyable.toString()} />
                    <Stat label="Drawn" value={drawn.toString()} />
                    <Stat label="Pending" value={pending.toString()} highlight={pending > 0n ? 'warning' : null} />
                </div>
                <div className="flex items-center justify-between mt-1">
                    <span className="text-xs text-fg-muted font-mono">
                        Pool · {formatTok(overview.prizePool)} {coinName}
                    </span>
                    <ChevronRight size={14} className="text-fg-muted group-hover:text-accent-cyan transition-colors" />
                </div>
            </div>
        </Link>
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
