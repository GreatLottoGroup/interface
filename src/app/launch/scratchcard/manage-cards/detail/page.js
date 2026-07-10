'use client';

import { Suspense, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAccount } from 'wagmi';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Pause, Play, StopCircle, AlertTriangle } from 'lucide-react';

import Card from '@/launch/components/card';
import Metric, { MetricList } from '@/launch/components/metric';
import WriteBtn from '@/launch/components/writeBtn';
import { cn } from '@/lib/cn';

import useAddress from '@/launch/hooks/address';
import useScratchCard from '@/launch/hooks/contracts/ScratchCard';
import useScratchCardNFT from '@/launch/hooks/contracts/ScratchCardNFT';
import useScratchCardPrizePool from '@/launch/hooks/contracts/ScratchCardPrizePool';
import { formatAmount, formatWholeToken, GreatCoinDecimals } from '@/launch/hooks/globalVars';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';

import CardSvgImage from '@/launch/scratchcard/components/CardSvgImage';
import CardStatusBadge, { getCardStatus } from '@/launch/scratchcard/components/CardStatusBadge';
import ProbabilityTable from '@/launch/scratchcard/components/ProbabilityTable';
import { deriveCardStats } from '@/launch/scratchcard/lib/cardStats';

export default function ScratchCardManageDetailPage() {
    return (
        <Suspense fallback={<DetailFallback />}>
            <ScratchCardManageDetail />
        </Suspense>
    );
}

function DetailFallback() {
    const t = useTranslations('ScratchCard.manage');
    return <div className="py-12 text-center text-fg-muted text-sm">{t('detailLoading')}</div>;
}

function ScratchCardManageDetail() {
    const t = useTranslations('ScratchCard');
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
    const {
        creatorAccruedOf, creatorWithdrawnOf, creatorPendingOf, withdrawCreator,
        isLoading: ppIsLoading, isPending: ppIsPending,
    } = useScratchCardPrizePool();

    const [overview, setOverview] = useState(null);
    // Creator sale-earnings ledger for THIS card (wei / GLC 18-decimals). Read alongside the overview.
    const [earnings, setEarnings] = useState({ accrued: 0n, withdrawn: 0n, pending: 0n });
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
            setError(e?.shortMessage || e?.message || t('manage.detailLoadFailed'));
            setOverview(null);
        } finally {
            setLoading(false);
        }
        // Creator earnings are auxiliary: read them separately so a PrizePool ledger read failure
        // (older pool, transient RPC) NEVER blanks the core card view (SVG / stats / actions).
        try {
            const [accrued, withdrawn, pending] = await Promise.all([
                creatorAccruedOf(tokenId),
                creatorWithdrawnOf(tokenId),
                creatorPendingOf(tokenId),
            ]);
            setEarnings({ accrued, withdrawn, pending });
        } catch (e) {
            console.error('[creator earnings] read failed (non-fatal)', e);
        }
    }, [tokenId, ScratchCardContractAddress, getCardOverview, creatorAccruedOf, creatorWithdrawnOf, creatorPendingOf, t]);

    useEffect(() => { refresh(); /* eslint-disable-next-line */ }, [tokenId, ScratchCardContractAddress]);

    const card = overview?.card;
    const status = card ? getCardStatus(card) : 'unknown';
    const isCreator = card?.creator && accountAddress && card.creator.toLowerCase() === accountAddress.toLowerCase();

    const coinName = card ? (getTokenName(card.payToken) || 'USD') : '';
    const decimals = card ? (getTokenDecimals(card.payToken) ?? 18) : 18;
    // wei formatter — ONLY for genuine on-chain wei amounts (prizePool). card.price / award
    // prizes are whole-token integers and MUST use formatWholeToken (see globalVars).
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
        return card.awards.map((row) => {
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
            setGlobalToast({ status: 'error', subTitle: label, message: t('manage.detailErrNotCreator') });
            return;
        }
        setActionLoading(true);
        try {
            const [tx] = await fn();
            if (tx) {
                setGlobalToast({ status: 'success', subTitle: label, message: t('manage.detailToastSubmitted') });
                await refresh();
            }
        } catch (e) {
            console.error(e);
            setGlobalToast({ status: 'error', subTitle: label, message: e?.shortMessage || e?.message || t('manage.detailToastFailed') });
        } finally {
            setActionLoading(false);
        }
    };
    const onPause = wrap(t('manage.detailToastPause'), () => pauseCard(tokenId));
    const onUnpause = wrap(t('manage.detailToastUnpause'), () => unpauseCard(tokenId));
    const onStop = wrap(t('manage.detailToastStop'), () => stopCard(tokenId));

    // Withdraw this card's accrued creator earnings (creator-only, single card).
    const onWithdrawEarnings = async () => {
        const subject = t('manage.earningsToastSubject');
        if (!isCreator) {
            setGlobalToast({ status: 'error', subTitle: subject, message: t('manage.detailErrNotCreator') });
            return;
        }
        setActionLoading(true);
        try {
            // gate on status (not just tx): a mined-but-reverted tx must not read "Withdrawal successful"
            const [, status] = await withdrawCreator(tokenId);
            if (status === 'success') {
                setGlobalToast({ status: 'success', subTitle: subject, message: t('manage.earningsToastWithdrawn') });
                await refresh();
            }
        } catch (e) {
            console.error(e);
            setGlobalToast({ status: 'error', subTitle: subject, message: e?.shortMessage || e?.message || t('manage.detailToastFailed') });
        } finally {
            setActionLoading(false);
        }
    };

    const stopBlocker = (() => {
        if (status === 'stopped') return t('manage.detailStopBlockerStopped');
        if (status === 'active') return t('manage.detailStopBlockerActive');
        if (sold > 0n) return t('manage.detailStopBlockerSold', { n: Number(sold) });
        if (pending > 0n) return t('manage.detailStopBlockerPending', { n: Number(pending) });
        return null;
    })();

    const isBusy = actionLoading || scIsLoading || scIsPending || nftIsLoading || nftIsPending || ppIsLoading || ppIsPending;

    // ============ render ============
    if (!ScratchCardContractAddress) {
        return (
            <div className="py-2">
                <Card title={t('manage.detailFallbackTitle')}>
                    <div className="py-8 text-center text-fg-secondary">{t('manage.detailContractNotConfigured')}</div>
                </Card>
            </div>
        );
    }

    if (tokenId == null) {
        return (
            <div className="py-2">
                <Card title={t('manage.detailFallbackTitle')}>
                    <div className="py-8 text-center text-fg-secondary">{t('manage.detailInvalidId')}</div>
                </Card>
            </div>
        );
    }

    if (!isConnected) {
        return (
            <div className="py-2">
                <Card title={t('manage.detailFallbackTitle')}>
                    <div className="py-8 text-center text-fg-secondary">{t('manage.detailConnectFirst')}</div>
                </Card>
            </div>
        );
    }

    if (loading && !card) {
        return (
            <div className="py-2">
                <Card title={t('manage.detailFallbackTitle')}>
                    <div className="py-12 text-center text-fg-muted text-sm">{t('manage.detailLoading')}</div>
                </Card>
            </div>
        );
    }

    if (error || !card) {
        return (
            <div className="py-2">
                <Card title={t('manage.detailFallbackTitle')}>
                    <div className="py-8 text-center">
                        <AlertTriangle className="mx-auto mb-3 text-warning" size={28} />
                        <p className="text-sm text-fg-secondary">{error || t('manage.detailNotFound')}</p>
                        <Link href="/launch/scratchcard/manage-cards" className="text-xs text-accent-cyan hover:underline mt-2 inline-block">
                            {t('manage.detailBackToManage')}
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
                    href="/launch/scratchcard/manage-cards"
                    className="inline-flex items-center gap-1.5 text-xs text-fg-muted hover:text-fg transition-colors"
                >
                    <ArrowLeft size={14} /> {t('manage.detailAllMyCards')}
                </Link>
                <CardStatusBadge status={status} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <Card title={card.name || t('explore.cardFallback', { tokenId })} subTitle={`#${tokenId.toString()}`}>
                    <CardSvgImage tokenId={card.tokenId ?? tokenId} />
                </Card>

                <Card title={t('manage.detailStatsTitle')} reload={refresh}>
                    <MetricList>
                        <Metric label={t('manage.detailMetricStatus')}><CardStatusBadge status={status} /></Metric>
                        <Metric label={t('manage.detailMetricCreator')}>
                            <span className="font-mono text-xs">{shortAddr(card.creator)}</span>
                        </Metric>
                        <Metric label={t('manage.detailMetricCreated')}>
                            <span className="font-mono text-xs">{formatDate(card.createdAt)}</span>
                        </Metric>
                        <Metric label={t('manage.detailMetricPayToken')}><span>{coinName}</span></Metric>
                        <Metric label={t('manage.detailMetricPrice')}><span className="font-mono">{formatWholeToken(card.price)} {coinName}</span></Metric>
                        <Metric label={t('manage.detailMetricTotalQuantity')}><span className="font-mono">{card.quantity.toString()}</span></Metric>
                        <Metric label={t('manage.detailMetricSold')}><span className="font-mono">{sold.toString()}</span></Metric>
                        <Metric label={t('manage.detailMetricDrawn')}><span className="font-mono">{drawn.toString()}</span></Metric>
                        <Metric label={t('manage.detailMetricBuyable')}><span className="font-mono">{buyable.toString()}</span></Metric>
                        <Metric label={t('manage.detailMetricSlotPool')}><span className="font-mono">{remaining.toString()}</span></Metric>
                        <Metric label={t('manage.detailMetricPending')}>
                            <span className={cn('font-mono', pending > 0n && 'text-warning')}>
                                {pending.toString()}
                            </span>
                        </Metric>
                        <Metric label={t('manage.detailMetricPrizePool')}>
                            <span className="font-mono">{formatTok(overview.prizePool)} {coinName}</span>
                        </Metric>
                    </MetricList>
                </Card>
            </div>

            <Card title={t('manage.detailAwardsRemaining')}>
                <ProbabilityTable
                    tiers={tiers}
                    emptyCount={emptyCount}
                    cardsRemaining={remaining}
                    awardRemaining={overview.awardRemaining}
                    formatAmount={formatWholeToken}
                />
            </Card>

            {isCreator && (
                <Card title={t('manage.earningsTitle')}>
                    <MetricList>
                        <Metric label={t('manage.earningsAccrued')}>
                            <span data-testid="creator-accrued" className="font-mono text-sm">
                                {formatAmount(earnings.accrued, GreatCoinDecimals)} GLC
                            </span>
                        </Metric>
                        <Metric label={t('manage.earningsWithdrawn')}>
                            <span data-testid="creator-withdrawn" className="font-mono text-sm text-fg-secondary">
                                {formatAmount(earnings.withdrawn, GreatCoinDecimals)} GLC
                            </span>
                        </Metric>
                        <Metric label={t('manage.earningsPending')}>
                            <span data-testid="creator-pending" className="font-mono text-sm text-accent-cyan">
                                {formatAmount(earnings.pending, GreatCoinDecimals)} GLC
                            </span>
                        </Metric>
                    </MetricList>
                    <WriteBtn
                        action={onWithdrawEarnings}
                        isLoading={isBusy}
                        disabled={!(earnings.pending > 0n)}
                        variant="primary"
                        size="md"
                        className="w-full mt-4"
                        dataTestId="creator-withdraw-btn"
                    >
                        {t('manage.earningsWithdraw')}
                    </WriteBtn>
                </Card>
            )}

            {isCreator && (
                <Card title={t('manage.detailActionsTitle')}>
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
                                <Pause size={14} /> {t('manage.detailActionPauseSales')}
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
                                    <Play size={14} /> {t('manage.detailActionUnpauseSales')}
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
                                    <StopCircle size={14} /> {t('manage.detailActionStopWithdraw')}
                                </WriteBtn>
                                {stopBlocker && (
                                    <span className="text-xs text-fg-muted self-center">
                                        {t('manage.detailStopBlockedPrefix')} {stopBlocker}
                                    </span>
                                )}
                            </>
                        )}
                        {status === 'stopped' && (
                            <span className="text-sm text-fg-muted">{t('manage.detailStoppedNote')}</span>
                        )}
                    </div>
                    <div className="mt-4 text-[0.7rem] text-fg-muted leading-relaxed">
                        {t.rich('manage.detailLifecycleNote', {
                            code: (chunks) => <code>{chunks}</code>,
                        })}
                    </div>
                </Card>
            )}

            {!isCreator && (
                <Card title={t('manage.detailActionsTitle')}>
                    <p className="text-sm text-fg-secondary">{t('manage.detailNotCreator')}</p>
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
