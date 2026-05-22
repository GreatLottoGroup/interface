'use client';

import { Suspense, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAccount } from 'wagmi';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Pause, Play, StopCircle, AlertTriangle } from 'lucide-react';

import Card from '@/launch/components/card';
import Metric, { MetricList } from '@/launch/components/metric';
import WriteBtn from '@/launch/components/writeBtn';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

import useAddress from '@/launch/hooks/address';
import useScratchCard from '@/launch/hooks/contracts/ScratchCard';
import useScratchCardNFT from '@/launch/hooks/contracts/ScratchCardNFT';
import { formatAmount } from '@/launch/hooks/globalVars';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';

import CardArtwork from '@/launch/scratchcard/components/CardArtwork';
import CardStatusBadge, { getCardStatus } from '@/launch/scratchcard/components/CardStatusBadge';
import ProbabilityTable from '@/launch/scratchcard/components/ProbabilityTable';
import { deriveCardStats } from '@/launch/scratchcard/lib/cardStats';

export default function ScratchCardManageDetailPage() {
    return (
        <Suspense fallback={<div className="py-12 text-center text-fg-muted text-sm">Loading…</div>}>
            <ScratchCardManageDetail />
        </Suspense>
    );
}

function ScratchCardManageDetail() {
    const searchParams = useSearchParams();
    const tokenIdStr = searchParams?.get('tokenId');
    const tokenId = useMemo(() => {
        try { return tokenIdStr != null && tokenIdStr !== '' ? BigInt(tokenIdStr) : null; } catch { return null; }
    }, [tokenIdStr]);

    const { address: accountAddress, isConnected } = useAccount();
    const { ScratchCardContractAddress, getTokenName, getTokenDecimals } = useAddress();
    const setGlobalToast = useContext(SetGlobalToastContext);

    const { getCardOverview, stopCard, isLoading: scIsLoading, isPending: scIsPending } = useScratchCard();
    const { pauseCard, unpauseCard, isLoading: nftIsLoading, isPending: nftIsPending } = useScratchCardNFT();

    const [overview, setOverview] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [actionLoading, setActionLoading] = useState(false);

    const refresh = useCallback(async () => {
        if (tokenId == null || !ScratchCardContractAddress) return;
        setLoading(true);
        setError(null);
        try {
            const ov = await getCardOverview(tokenId);
            setOverview(ov);
        } catch (e) {
            console.error(e);
            setError(e?.shortMessage || e?.message || 'Failed to load card');
            setOverview(null);
        } finally {
            setLoading(false);
        }
    }, [tokenId, ScratchCardContractAddress, getCardOverview]);

    useEffect(() => { refresh(); /* eslint-disable-next-line */ }, [tokenId, ScratchCardContractAddress]);

    const card = overview?.card;
    const status = card ? getCardStatus(card) : 'unknown';
    const isCreator = card?.creator && accountAddress && card.creator.toLowerCase() === accountAddress.toLowerCase();

    const coinName = card ? (getTokenName(card.payToken) || (card.isEth ? 'ETH' : 'USD')) : '';
    const decimals = card ? (getTokenDecimals(card.payToken) ?? 18) : 18;
    const formatTok = useCallback((units) => {
        if (units == null) return '—';
        try { return formatAmount(BigInt(units), decimals); } catch { return units.toString(); }
    }, [decimals]);

    // ============ derived numbers (see lib/cardStats.js for accounting rules) ============
    const { sold, remainingCards: remaining, pending, drawn, buyable } = deriveCardStats(card, overview);

    // ============ stats for ProbabilityTable ============
    const tiers = useMemo(() => {
        if (!card?.awards || !overview) return [];
        const q = card.quantity;
        return card.awards.map((row, i) => {
            const prize = BigInt(Array.isArray(row) ? row[0] : row.prize ?? 0);
            const count = BigInt(Array.isArray(row) ? row[1] : row.count ?? 0);
            const probability = q > 0n ? Number(count) / Number(q) : 0;
            const ev = q > 0n ? (Number(prize) * Number(count)) / Number(q) : 0;
            return { prize, count, probability, ev };
        });
    }, [card, overview]);

    const emptyCount = useMemo(() => {
        if (!card) return 0n;
        let sum = 0n;
        for (const row of card.awards) {
            const c = BigInt(Array.isArray(row) ? row[1] : row.count ?? 0);
            sum += c;
        }
        return card.quantity > sum ? card.quantity - sum : 0n;
    }, [card]);

    // ============ actions ============
    const wrap = (label, fn) => async () => {
        if (!isCreator) {
            setGlobalToast({ status: 'error', subTitle: label, message: 'Only the creator can perform this action' });
            return;
        }
        setActionLoading(true);
        try {
            const [tx] = await fn();
            if (tx) {
                setGlobalToast({ status: 'success', subTitle: label, message: 'Transaction submitted' });
                await refresh();
            }
        } catch (e) {
            console.error(e);
            setGlobalToast({ status: 'error', subTitle: label, message: e?.shortMessage || e?.message || 'failed' });
        } finally {
            setActionLoading(false);
        }
    };
    const onPause = wrap('Pause', () => pauseCard(tokenId));
    const onUnpause = wrap('Unpause', () => unpauseCard(tokenId));
    const onStop = wrap('Stop', () => stopCard(tokenId));

    const stopBlocker = (() => {
        if (status === 'stopped') return 'Already stopped';
        if (status === 'active') return 'Pause first before stopping';
        if (sold > 0n) return `${sold.toString()} card${sold === 1n ? '' : 's'} still held — wait for buyers to draw or refund`;
        if (pending > 0n) return `${pending.toString()} pending draw${pending === 1n ? '' : 's'} in flight`;
        return null;
    })();

    const isBusy = actionLoading || scIsLoading || scIsPending || nftIsLoading || nftIsPending;

    // ============ render ============
    if (!ScratchCardContractAddress) {
        return (
            <div className="py-2">
                <Card title="Card detail">
                    <div className="py-8 text-center text-fg-secondary">
                        ScratchCard contract not configured for this chain yet.
                    </div>
                </Card>
            </div>
        );
    }

    if (tokenId == null) {
        return (
            <div className="py-2">
                <Card title="Card detail">
                    <div className="py-8 text-center text-fg-secondary">Invalid card id.</div>
                </Card>
            </div>
        );
    }

    if (!isConnected) {
        return (
            <div className="py-2">
                <Card title="Card detail">
                    <div className="py-8 text-center text-fg-secondary">Connect your wallet first.</div>
                </Card>
            </div>
        );
    }

    if (loading && !card) {
        return (
            <div className="py-2">
                <Card title="Card detail">
                    <div className="py-12 text-center text-fg-muted text-sm">Loading…</div>
                </Card>
            </div>
        );
    }

    if (error || !card) {
        return (
            <div className="py-2">
                <Card title="Card detail">
                    <div className="py-8 text-center">
                        <AlertTriangle className="mx-auto mb-3 text-warning" size={28} />
                        <p className="text-sm text-fg-secondary">{error || 'Card not found'}</p>
                        <Link href="/launch/scratchcard/manage" className="text-xs text-accent-cyan hover:underline mt-2 inline-block">
                            ← Back to manage
                        </Link>
                    </div>
                </Card>
            </div>
        );
    }

    return (
        <div className="py-2 space-y-5">
            <div className="flex items-center justify-between gap-3 flex-wrap">
                <Link
                    href="/launch/scratchcard/manage"
                    className="inline-flex items-center gap-1.5 text-xs text-fg-muted hover:text-fg transition-colors"
                >
                    <ArrowLeft size={14} /> All my cards
                </Link>
                <CardStatusBadge status={status} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <Card title={card.name || `Card #${tokenId.toString()}`} subTitle={`#${tokenId.toString()}`}>
                    <CardArtwork card={card} coinName={coinName} formatAmount={formatTok} />
                </Card>

                <Card title="Stats" reload={refresh}>
                    <MetricList>
                        <Metric label="Status"><CardStatusBadge status={status} /></Metric>
                        <Metric label="Creator">
                            <span className="font-mono text-xs">{shortAddr(card.creator)}</span>
                        </Metric>
                        <Metric label="Created">
                            <span className="font-mono text-xs">{formatDate(card.createdAt)}</span>
                        </Metric>
                        <Metric label="Pay token"><span>{coinName}</span></Metric>
                        <Metric label="Price"><span className="font-mono">{formatTok(card.price)} {coinName}</span></Metric>
                        <Metric label="Total quantity"><span className="font-mono">{card.quantity.toString()}</span></Metric>
                        <Metric label="Sold (held)"><span className="font-mono">{sold.toString()}</span></Metric>
                        <Metric label="Drawn"><span className="font-mono">{drawn.toString()}</span></Metric>
                        <Metric label="Buyable"><span className="font-mono">{buyable.toString()}</span></Metric>
                        <Metric label="Slot pool (draw-side)"><span className="font-mono">{remaining.toString()}</span></Metric>
                        <Metric label="Pending draws">
                            <span className={cn('font-mono', pending > 0n && 'text-warning')}>
                                {pending.toString()}
                            </span>
                        </Metric>
                        <Metric label="Prize pool">
                            <span className="font-mono">{formatTok(overview.prizePool)} {coinName}</span>
                        </Metric>
                    </MetricList>
                </Card>
            </div>

            <Card title="Awards remaining">
                <ProbabilityTable
                    tiers={tiers}
                    emptyCount={emptyCount}
                    cardsRemaining={remaining}
                    awardRemaining={overview.awardRemaining}
                    formatAmount={formatTok}
                />
            </Card>

            {isCreator && (
                <Card title="Actions">
                    {card.description && (
                        <p className="text-sm text-fg-secondary mb-4">{card.description}</p>
                    )}
                    <div className="flex flex-wrap gap-3">
                        {status === 'active' && (
                            <WriteBtn
                                action={onPause}
                                isLoading={isBusy}
                                variant="secondary"
                                size="md"
                                className="gap-2"
                            >
                                <Pause size={14} /> Pause sales
                            </WriteBtn>
                        )}
                        {status === 'paused' && (
                            <>
                                <WriteBtn
                                    action={onUnpause}
                                    isLoading={isBusy}
                                    variant="secondary"
                                    size="md"
                                    className="gap-2"
                                >
                                    <Play size={14} /> Unpause sales
                                </WriteBtn>
                                <WriteBtn
                                    action={onStop}
                                    isLoading={isBusy}
                                    disabled={!!stopBlocker}
                                    variant="danger"
                                    size="md"
                                    className={cn('gap-2', stopBlocker && 'opacity-50 cursor-not-allowed')}
                                    title={stopBlocker || ''}
                                >
                                    <StopCircle size={14} /> Stop & withdraw
                                </WriteBtn>
                                {stopBlocker && (
                                    <span className="text-xs text-fg-muted self-center">
                                        Stop blocked: {stopBlocker}
                                    </span>
                                )}
                            </>
                        )}
                        {status === 'stopped' && (
                            <span className="text-sm text-fg-muted">
                                This card has been stopped. The remaining prize pool was returned to the creator.
                            </span>
                        )}
                    </div>
                    <div className="mt-4 text-[0.7rem] text-fg-muted leading-relaxed">
                        Lifecycle is linear: <code>Active → Paused → Stopped</code>. Pause closes sales but
                        keeps unsettled cards drawable. Stop is final and only available once all cards
                        have been redeemed (no held supply, no pending draws).
                    </div>
                </Card>
            )}

            {!isCreator && (
                <Card title="Actions">
                    <p className="text-sm text-fg-secondary">
                        You are not the creator of this card; only the issuer can pause / stop it.
                    </p>
                </Card>
            )}
        </div>
    );
}

function shortAddr(a) {
    if (!a) return '—';
    return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

function formatDate(secs) {
    if (!secs) return '—';
    try {
        const d = new Date(Number(secs) * 1000);
        return d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
    } catch {
        return '—';
    }
}
