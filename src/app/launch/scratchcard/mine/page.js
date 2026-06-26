'use client';

import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAccount, useChainId, useConfig } from 'wagmi';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Layers, Ticket as TicketIcon, ChevronRight, Coins, Sparkles, AlertCircle } from 'lucide-react';

import Card from '@/launch/components/card';
import WriteBtn from '@/launch/components/writeBtn';
import { cn } from '@/lib/cn';

import { getTransactionReceipt } from 'wagmi/actions';
import { decodeEventLog } from 'viem';

import useAddress from '@/launch/hooks/address';
import useScratchCard from '@/launch/hooks/contracts/ScratchCard';
import useScratchCardNFT from '@/launch/hooks/contracts/ScratchCardNFT';
import useScratchCardPrizePool from '@/launch/hooks/contracts/ScratchCardPrizePool';
import useDrawActions from '@/launch/hooks/useDrawActions';
import { formatAmount, MaxDrawQuantity, getTxUrl } from '@/launch/hooks/globalVars';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';

import ScratchCardABI from '@/abi/ScratchCard.json';
import ScratchCardNFTABI from '@/abi/ScratchCardNFT.json';
import ScratchCardPrizePoolABI from '@/abi/ScratchCardPrizePool.json';

import CardSvgImage from '@/launch/scratchcard/components/CardSvgImage';
import CardStatusBadge, { getCardStatus } from '@/launch/scratchcard/components/CardStatusBadge';
import PendingDrawList from '@/launch/scratchcard/components/PendingDrawList';
import ScratchOverlay from '@/launch/scratchcard/components/ScratchOverlay';

import useDrawWatcher from '@/launch/scratchcard/hooks/useDrawWatcher';
import useEntropyFee from '@/launch/scratchcard/hooks/useEntropyFee';

import { persistPendingFromReceipt } from '@/launch/lib/drawReceipt';
import { chunkedAll } from '@/launch/scratchcard/lib/rpcChunk';

const RPC_CONCURRENCY = 20;

const TAB_DEFS = [
    { v: 'cards',    labelKey: 'tabCards',    icon: Layers },
    { v: 'tickets',  labelKey: 'tabTickets',  icon: TicketIcon },
    { v: 'pending',  labelKey: 'tabInflight', icon: Sparkles },
    { v: 'payouts',  labelKey: 'tabPayouts',  icon: Coins },
];

export default function ScratchCardMine() {
    const t = useTranslations('ScratchCard');
    const { address: accountAddress, isConnected } = useAccount();
    const chainId = useChainId();
    const config = useConfig();
    const {
        ScratchCardContractAddress, ScratchCardPrizePoolContractAddress, PrizePoolContractAddress,
        entropyAddress, entropyProvider, getTokenName, getTokenDecimals,
    } = useAddress();
    const setGlobalToast = useContext(SetGlobalToastContext);

    const sc = useScratchCard();
    const nft = useScratchCardNFT();
    const scPool = useScratchCardPrizePool();
    const fee = useEntropyFee({ enabled: !!ScratchCardContractAddress });
    const watcher = useDrawWatcher({ enabled: !!ScratchCardContractAddress });
    const actions = useDrawActions({
        contractAddress: ScratchCardContractAddress,
        abi: [...ScratchCardABI, ...ScratchCardNFTABI],
        entropyAddress, entropyProvider,
        payoutAddress: ScratchCardPrizePoolContractAddress || PrizePoolContractAddress,
        payoutAbi: ScratchCardPrizePoolABI,
        feeFn: 'getEntropyFee',
    });

    const [tab, setTab] = useState('cards');
    const [recoverBusy, setRecoverBusy] = useState(false);

    // Manual reveal recovery (gas only) — must be attempted before retry.
    const onReveal = useCallback(async (entry) => {
        setRecoverBusy(true);
        try {
            const [tx, status] = await actions.reveal(entry);
            if (tx && status === 'success') {
                setGlobalToast({ status: 'success', subTitle: t('mine.inflightTitle'), message: t('mine.drawSuccess') });
                watcher.forget(entry.seq);
                watcher.reload();
            }
        } catch (e) {
            setGlobalToast({ status: 'error', subTitle: t('mine.inflightTitle'), message: e?.shortMessage || e?.message || t('mine.claimGenericFailure') });
        } finally {
            setRecoverBusy(false);
        }
    }, [actions, watcher, setGlobalToast, t]);

    // Re-draw via retryRequest — abandons the old sequence, pays a new entropy fee.
    const onRetry = useCallback(async (entry) => {
        setRecoverBusy(true);
        try {
            const [tx, status, meta] = await actions.retry(entry.seq);
            if (tx && status === 'success') {
                // Re-track under the new sequenceNumber decoded from RequestRetried.
                let newSeq;
                try {
                    const receipt = await getTransactionReceipt(config, { hash: tx });
                    for (const log of receipt.logs) {
                        try {
                            const dec = decodeEventLog({ abi: ScratchCardABI, data: log.data, topics: log.topics, eventName: 'RequestRetried', strict: false });
                            if (dec?.eventName === 'RequestRetried' && dec.args?.newSequenceNumber != null) {
                                newSeq = dec.args.newSequenceNumber.toString();
                                break;
                            }
                        } catch { /* not this event */ }
                    }
                } catch { /* receipt decode best-effort */ }
                watcher.forget(entry.seq);
                if (newSeq) {
                    watcher.addPending({
                        ...entry,
                        seq: newSeq,
                        requestedAt: Math.floor(Date.now() / 1000),
                        userRandomNumber: meta?.newUserRandomNumber ?? entry.userRandomNumber,
                        entropyProvider: entry.entropyProvider ?? entropyProvider,
                        kind: 'retry',
                    });
                }
                setGlobalToast({ status: 'success', subTitle: t('mine.inflightTitle'), message: t('mine.drawSuccess') });
                watcher.reload();
            }
        } catch (e) {
            setGlobalToast({ status: 'error', subTitle: t('mine.inflightTitle'), message: e?.shortMessage || e?.message || t('mine.claimGenericFailure') });
        } finally {
            setRecoverBusy(false);
        }
    }, [actions, watcher, config, entropyProvider, setGlobalToast, t]);

    if (!ScratchCardContractAddress) {
        return (
            <div className="py-2">
                <Card title={t('mine.pageTitle')}>
                    <div className="py-8 text-center text-fg-secondary">
                        {t('explore.contractNotConfigured')}
                    </div>
                </Card>
            </div>
        );
    }

    if (!isConnected) {
        return (
            <div className="py-2">
                <Card title={t('mine.pageTitle')}>
                    <div className="py-8 text-center text-fg-secondary">{t('mine.connectWallet')}</div>
                </Card>
            </div>
        );
    }

    const txExplorer = (hash) => getTxUrl(chainId, hash);

    return (
        <div className="py-2 space-y-4">
            <div className="flex flex-wrap items-center gap-1 border-b border-border-subtle pb-2">
                {TAB_DEFS.map(({ v, labelKey, icon: Icon }) => (
                    <button
                        key={v}
                        type="button"
                        onClick={() => setTab(v)}
                        className={cn(
                            'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm transition-all',
                            tab === v
                                ? 'text-fg bg-bg-overlay shadow-[inset_0_0_0_1px_var(--border-subtle)]'
                                : 'text-fg-secondary hover:text-fg hover:bg-bg-overlay'
                        )}
                    >
                        <Icon size={14} /> {t(`mine.${labelKey}`)}
                    </button>
                ))}
            </div>

            {tab === 'cards' && (
                <MyCardsTab
                    t={t}
                    accountAddress={accountAddress}
                    config={config}
                    nft={nft}
                    sc={sc}
                    fee={fee}
                    watcher={watcher}
                    entropyProvider={entropyProvider}
                    getTokenName={getTokenName}
                    getTokenDecimals={getTokenDecimals}
                    setGlobalToast={setGlobalToast}
                />
            )}
            {tab === 'tickets' && (
                <MyTicketsTab
                    t={t}
                    accountAddress={accountAddress}
                    nft={nft}
                    getTokenName={getTokenName}
                    getTokenDecimals={getTokenDecimals}
                />
            )}
            {tab === 'pending' && (
                <Card title={t('mine.inflightTitle')} reload={watcher.reload}>
                    <PendingDrawList
                        entries={watcher.watched}
                        onReveal={onReveal}
                        onRetry={onRetry}
                        onForget={watcher.forget}
                        busy={recoverBusy}
                        txExplorer={txExplorer}
                        showEmpty
                    />
                </Card>
            )}
            {tab === 'payouts' && (
                <PendingPayoutsTab
                    t={t}
                    accountAddress={accountAddress}
                    scPool={scPool}
                    setGlobalToast={setGlobalToast}
                />
            )}
        </div>
    );
}

/* ============== My Cards ============== */

function MyCardsTab({ t, accountAddress, config, nft, sc, fee, watcher, entropyProvider, getTokenName, getTokenDecimals, setGlobalToast }) {
    const [groups, setGroups] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [actionBusy, setActionBusy] = useState(false);
    // tokenId string -> on-chain SVG data-URI (bulk-fetched alongside overviews)
    const [svgById, setSvgById] = useState({});

    const refresh = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const len = Number(await nft.balanceOfCards(accountAddress));
            if (len === 0) { setGroups([]); return; }
            const ids = await chunkedAll(
                Array.from({ length: len }, (_, i) => BigInt(i)),
                RPC_CONCURRENCY,
                (i) => nft.tokenOfOwnerByIndexOfCards(accountAddress, i),
            );
            // ERC6909 — multiple distinct tokenIds may repeat across the index
            // when balance > 1 unless the contract dedups. Group by tokenId, fetch
            // overview + balance once per group.
            const uniq = Array.from(new Set(ids.map((x) => x.toString())));
            const overviews = await chunkedAll(uniq, RPC_CONCURRENCY, async (idStr) => {
                const tokenId = BigInt(idStr);
                const [ov, bal] = await Promise.all([
                    sc.getCardOverview(tokenId),
                    nft.balanceOf(accountAddress, tokenId),
                ]);
                return { tokenId, ov, balance: BigInt(bal ?? 0) };
            });
            const heldGroups = overviews.filter((g) => g.balance > 0n);
            setGroups(heldGroups);
            // Bulk-fetch on-chain SVGs for held cards (bounded concurrency); pass
            // the data-URI down so per-card render doesn't burst tokenURI reads.
            try {
                const heldIds = heldGroups.map((g) => g.tokenId);
                // Per-item resilient: one bad tokenURI degrades only that card.
                const svgs = await chunkedAll(heldIds, RPC_CONCURRENCY, async (id) => {
                    try { return await nft.getNftSVG(id); } catch { return null; }
                });
                const map = {};
                heldIds.forEach((id, i) => {
                    const svg = svgs[i];
                    if (svg) map[id.toString()] = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
                });
                setSvgById(map);
            } catch { /* artwork non-critical; leave placeholders */ }
        } catch (e) {
            console.error(e);
            setError(e?.shortMessage || e?.message || 'Failed to load cards');
            setGroups([]);
        } finally {
            setLoading(false);
        }
    }, [accountAddress, nft, sc]);

    useEffect(() => { refresh(); }, [refresh]);

    const onDraw = async (tokenId, balance, card) => {
        if (fee.fee == null) {
            setGlobalToast({ status: 'error', subTitle: t('mine.drawToastSubTitle'), message: t('mine.drawFeeNotLoaded') });
            return;
        }
        const qty = balance > BigInt(MaxDrawQuantity) ? BigInt(MaxDrawQuantity) : balance;
        setActionBusy(true);
        try {
            const result = await sc.draw(tokenId, qty, { fee: fee.fee, feeBudget: fee.withBuffer });
            const tx = Array.isArray(result) ? result[0] : result;
            const status = Array.isArray(result) ? result[1] : null;
            const meta = Array.isArray(result) ? result[2] : null;
            if (tx && status === 'success') {
                const coinName = getTokenName(card.payToken) || 'USD';
                const decimals = getTokenDecimals(card.payToken) ?? 18;
                await persistPendingFromReceipt({
                    config, txHash: tx,
                    abi: ScratchCardABI, eventName: 'ScratchCardDrawRequested',
                    addPending: watcher.addPending, kind: 'draw',
                    userRandomNumber: meta?.userRandomNumber, entropyProvider,
                    paidFeeWei: fee.withBuffer, fallbackTokenId: tokenId, fallbackQuantity: Number(qty),
                    coin: { payToken: card.payToken, decimals, name: coinName },
                });
                setGlobalToast({ status: 'success', subTitle: t('mine.drawToastSubTitle'), message: t('mine.drawSuccess') });
                refresh();
            }
        } catch (e) {
            setGlobalToast({ status: 'error', subTitle: t('mine.drawToastSubTitle'), message: e?.shortMessage || e?.message || t('mine.claimGenericFailure') });
        } finally {
            setActionBusy(false);
        }
    };

    if (loading && groups.length === 0) return <Card title={t('mine.tabCards')}><div className="py-8 text-center text-fg-muted text-sm">{t('mine.loading')}</div></Card>;
    if (error) return <Card title={t('mine.tabCards')}><div className="py-3 px-3 text-xs text-warning bg-warning/10 border border-warning/30 rounded-md">{error}</div></Card>;
    if (groups.length === 0) {
        return (
            <Card title={t('mine.tabCards')} reload={refresh}>
                <div className="py-12 text-center">
                    <Layers className="mx-auto mb-3 text-fg-muted" size={28} />
                    <p className="text-sm text-fg-secondary">{t('mine.cardsEmptyTitle')}</p>
                    <p className="text-xs text-fg-muted mt-1">
                        {t.rich('mine.cardsEmptyHint', {
                            link: (chunks) => (
                                <Link href="/launch/scratchcard/explore" className="underline hover:text-fg">{chunks}</Link>
                            ),
                        })}
                    </p>
                </div>
            </Card>
        );
    }
    return (
        <Card title={t('mine.tabCards')} subTitle={t('mine.cardsCount', { n: groups.length })} reload={refresh}>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {groups.map(({ tokenId, ov, balance }) => {
                    const card = ov.card;
                    const status = getCardStatus(card);
                    const coinName = getTokenName(card.payToken) || 'USD';
                    const decimals = getTokenDecimals(card.payToken) ?? 18;
                    const fmt = (u) => formatAmount(BigInt(u ?? 0), decimals);
                    return (
                        <div key={tokenId.toString()} className="rounded-lg border border-border-subtle bg-white/[0.02] flex flex-col">
                            <div className="p-3 pb-2"><CardSvgImage tokenId={tokenId} src={svgById[tokenId.toString()]} /></div>
                            <div className="px-4 pb-3 flex flex-col gap-2">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="min-w-0">
                                        <div className="text-sm font-semibold truncate">{card.name || t('explore.cardFallback', { tokenId })}</div>
                                        <div className="text-[0.7rem] text-fg-muted font-mono">#{tokenId.toString()}</div>
                                    </div>
                                    <CardStatusBadge status={status} />
                                </div>
                                <div className="text-xs text-fg-muted">
                                    {t('mine.cardsHeld')}: <span className="font-mono text-fg-secondary">{balance.toString()}</span> · {t('mine.cardsTopPrize')}:{' '}
                                    <span className="font-mono text-fg-secondary">{fmt(topPrize(card.awards))} {coinName}</span>
                                </div>
                                <div className="flex items-center gap-2 flex-wrap mt-1">
                                    <WriteBtn
                                        action={() => onDraw(tokenId, balance, card)}
                                        isLoading={actionBusy}
                                        variant="primary"
                                        size="sm"
                                    >
                                        <Sparkles size={12} /> {t('mine.drawN', { n: balance > BigInt(MaxDrawQuantity) ? MaxDrawQuantity : balance.toString() })}
                                    </WriteBtn>
                                    <Link
                                        href={`/launch/scratchcard/card/?tokenId=${tokenId.toString()}`}
                                        className="text-xs text-accent-cyan hover:underline inline-flex items-center gap-1"
                                    >
                                        {t('mine.openDetail')} <ChevronRight size={12} />
                                    </Link>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </Card>
    );
}

/* ============== My Tickets ============== */

function MyTicketsTab({ t, accountAddress, nft, getTokenName, getTokenDecimals }) {
    const [tickets, setTickets] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [filter, setFilter] = useState('all'); // 'all' | 'winning'

    const refresh = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const len = Number(await nft.balanceOfTickets(accountAddress));
            if (len === 0) { setTickets([]); return; }
            const ids = await chunkedAll(
                Array.from({ length: len }, (_, i) => BigInt(i)),
                RPC_CONCURRENCY,
                (i) => nft.tokenOfOwnerByIndexOfTickets(accountAddress, i),
            );
            const tk = await chunkedAll(ids, RPC_CONCURRENCY, (id) => nft.getTicket(id));
            setTickets(tk.map((t, i) => ({ ...t, tokenId: ids[i] })));
        } catch (e) {
            console.error(e);
            setError(e?.shortMessage || e?.message || 'Failed to load tickets');
            setTickets([]);
        } finally {
            setLoading(false);
        }
    }, [accountAddress, nft]);

    useEffect(() => { refresh(); }, [refresh]);

    const filtered = useMemo(() => {
        if (filter === 'winning') return tickets.filter((t) => BigInt(t.bonus ?? 0) > 0n);
        return tickets;
    }, [tickets, filter]);

    if (loading && tickets.length === 0) return <Card title={t('mine.tabTickets')}><div className="py-8 text-center text-fg-muted text-sm">{t('mine.loading')}</div></Card>;
    if (error) return <Card title={t('mine.tabTickets')}><div className="py-3 px-3 text-xs text-warning bg-warning/10 border border-warning/30 rounded-md">{error}</div></Card>;

    return (
        <Card title={t('mine.tabTickets')} subTitle={t('mine.ticketsCount', { n: tickets.length })} reload={refresh}>
            <div className="mb-3 inline-flex items-center gap-1">
                {[
                    { v: 'all', label: t('mine.filterAll') },
                    { v: 'winning', label: t('mine.filterWinning') },
                ].map(({ v, label }) => (
                    <button
                        key={v}
                        type="button"
                        onClick={() => setFilter(v)}
                        className={cn(
                            'px-2.5 py-1 rounded text-xs',
                            filter === v
                                ? 'text-fg bg-bg-overlay shadow-[inset_0_0_0_1px_var(--border-subtle)]'
                                : 'text-fg-secondary hover:text-fg hover:bg-bg-overlay/60'
                        )}
                    >
                        {label}
                    </button>
                ))}
            </div>
            {filtered.length === 0 ? (
                <div className="py-12 text-center">
                    <TicketIcon className="mx-auto mb-3 text-fg-muted" size={28} />
                    <p className="text-sm text-fg-secondary">{filter === 'winning' ? t('mine.ticketsEmptyWinning') : t('mine.ticketsEmptyAll')}</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {filtered.map((entry) => {
                        const card = entry.card;
                        const bonus = BigInt(entry.bonus ?? 0);
                        const decimals = getTokenDecimals(card.payToken) ?? 18;
                        const coinName = getTokenName(card.payToken) || 'USD';
                        const fmt = (u) => formatAmount(BigInt(u ?? 0), decimals);
                        const isWinning = bonus > 0n;
                        return (
                            <div key={entry.tokenId.toString()} className={cn(
                                'rounded-lg border p-3 flex flex-col gap-2',
                                isWinning ? 'border-success/40 bg-success/5' : 'border-border-subtle bg-bg-overlay/30',
                            )}>
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="min-w-0">
                                        <div className="text-sm font-semibold truncate">{card.name || t('explore.cardFallback', { tokenId: card.tokenId })}</div>
                                        <div className="text-[0.7rem] text-fg-muted font-mono">{t('mine.ticketShort')} #{entry.tokenId.toString()}</div>
                                    </div>
                                    {isWinning ? (
                                        <span className="text-[0.7rem] text-success font-mono uppercase tracking-wider">{t('common.winner')}</span>
                                    ) : (
                                        <span className="text-[0.7rem] text-fg-muted font-mono uppercase tracking-wider">{t('common.empty')}</span>
                                    )}
                                </div>
                                <div className="h-20">
                                    <ScratchOverlay label={isWinning ? t('common.revealPrize') : t('common.reveal')}>
                                        <div className="w-full h-full rounded-md flex items-center justify-center">
                                            <span className={cn('font-mono text-2xl', isWinning ? 'text-success' : 'text-fg-muted')}>
                                                {isWinning ? `${fmt(bonus)} ${coinName}` : t('mine.noPrize')}
                                            </span>
                                        </div>
                                    </ScratchOverlay>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </Card>
    );
}

/* ============== Pending Payouts ============== */

function PendingPayoutsTab({ t, accountAddress, scPool, setGlobalToast }) {
    // Single-currency GLC on the separate PrizePool — no isEth, no coin lookup.
    const [amount, setAmount] = useState(0n);
    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState(false);

    const refresh = useCallback(async () => {
        if (!accountAddress) return;
        setLoading(true);
        try {
            const a = await scPool.pendingPayoutOf(accountAddress);
            setAmount(BigInt(a ?? 0));
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    }, [accountAddress, scPool]);

    useEffect(() => { refresh(); }, [refresh]);

    const claim = async () => {
        setBusy(true);
        try {
            const [tx, status] = await scPool.claimPayout();
            if (tx && status === 'success') {
                setGlobalToast({ status: 'success', subTitle: t('mine.claimPayoutSubTitle'), message: t('mine.claimRefundSuccess') });
                refresh();
            }
        } catch (e) {
            setGlobalToast({ status: 'error', subTitle: t('mine.claimPayoutSubTitle'), message: e?.shortMessage || e?.message || t('mine.claimGenericFailure') });
        } finally {
            setBusy(false);
        }
    };

    const hasPayout = amount > 0n;

    return (
        <Card title={t('mine.payouts.title')} reload={refresh}>
            <div className="text-xs text-fg-muted mb-4 leading-relaxed flex items-start gap-2">
                <AlertCircle size={12} className="mt-0.5 shrink-0" />
                <span>{t('mine.payouts.notice')}</span>
            </div>
            {loading && !hasPayout && (
                <div className="py-6 text-center text-fg-muted text-sm">{t('mine.loading')}</div>
            )}
            {!loading && !hasPayout && (
                <div className="py-8 text-center">
                    <Coins className="mx-auto mb-2 text-fg-muted" size={24} />
                    <p className="text-sm text-fg-muted">{t('mine.payouts.empty')}</p>
                </div>
            )}
            {hasPayout && (
                <div className="rounded-md border border-warning/40 bg-warning/5 p-3 flex flex-col gap-2 max-w-sm">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs uppercase tracking-wider text-warning">{t('mine.payouts.stablecoin')}</span>
                        <span className="text-[0.7rem] text-fg-muted font-mono">GLC</span>
                    </div>
                    <div className="text-lg font-mono">{formatAmount(amount, 18)} GLC</div>
                    <WriteBtn action={claim} isLoading={busy} variant="primary" size="sm">
                        {t('common.claim')}
                    </WriteBtn>
                </div>
            )}
        </Card>
    );
}

function topPrize(awards) {
    let m = 0n;
    for (const row of awards ?? []) {
        const p = BigInt(Array.isArray(row) ? row[0] : row.prize ?? 0);
        if (p > m) m = p;
    }
    return m;
}
