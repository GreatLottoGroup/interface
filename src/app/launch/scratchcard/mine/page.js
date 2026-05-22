'use client';

import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAccount, useChainId, useConfig } from 'wagmi';
import Link from 'next/link';
import { Layers, Ticket as TicketIcon, ChevronRight, Coins, Sparkles, AlertCircle } from 'lucide-react';

import Card from '@/launch/components/card';
import WriteBtn from '@/launch/components/writeBtn';
import { cn } from '@/lib/cn';

import useAddress from '@/launch/hooks/address';
import useScratchCard from '@/launch/hooks/contracts/ScratchCard';
import useScratchCardNFT from '@/launch/hooks/contracts/ScratchCardNFT';
import { formatAmount, MaxDrawQuantity, getTxUrl } from '@/launch/hooks/globalVars';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';

import CardArtwork from '@/launch/scratchcard/components/CardArtwork';
import CardStatusBadge, { getCardStatus } from '@/launch/scratchcard/components/CardStatusBadge';
import PendingDrawList from '@/launch/scratchcard/components/PendingDrawList';
import ScratchOverlay from '@/launch/scratchcard/components/ScratchOverlay';

import useDrawWatcher from '@/launch/scratchcard/hooks/useDrawWatcher';
import useEntropyFee from '@/launch/scratchcard/hooks/useEntropyFee';

import { persistPendingFromReceipt } from '@/launch/scratchcard/lib/drawReceipt';
import { chunkedAll } from '@/launch/scratchcard/lib/rpcChunk';

const RPC_CONCURRENCY = 20;

const TABS = [
    { v: 'cards',    label: 'My Cards',        icon: Layers },
    { v: 'tickets',  label: 'My Tickets',      icon: TicketIcon },
    { v: 'pending',  label: 'In-flight Draws', icon: Sparkles },
    { v: 'payouts',  label: 'Pending Payouts', icon: Coins },
];

export default function ScratchCardMine() {
    const { address: accountAddress, isConnected } = useAccount();
    const chainId = useChainId();
    const config = useConfig();
    const { ScratchCardContractAddress, getTokenName, getTokenDecimals } = useAddress();
    const setGlobalToast = useContext(SetGlobalToastContext);

    const sc = useScratchCard();
    const nft = useScratchCardNFT();
    const fee = useEntropyFee({ enabled: !!ScratchCardContractAddress });
    const watcher = useDrawWatcher({ enabled: !!ScratchCardContractAddress });

    const [tab, setTab] = useState('cards');

    if (!ScratchCardContractAddress) {
        return (
            <div className="py-2">
                <Card title="My ScratchCards">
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
                <Card title="My ScratchCards">
                    <div className="py-8 text-center text-fg-secondary">Connect your wallet to view your cards.</div>
                </Card>
            </div>
        );
    }

    const txExplorer = (hash) => getTxUrl(chainId, hash);

    return (
        <div className="py-2 space-y-4">
            <div className="flex flex-wrap items-center gap-1 border-b border-border-subtle pb-2">
                {TABS.map(({ v, label, icon: Icon }) => (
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
                        <Icon size={14} /> {label}
                    </button>
                ))}
            </div>

            {tab === 'cards' && (
                <MyCardsTab
                    accountAddress={accountAddress}
                    config={config}
                    nft={nft}
                    sc={sc}
                    fee={fee}
                    watcher={watcher}
                    getTokenName={getTokenName}
                    getTokenDecimals={getTokenDecimals}
                    setGlobalToast={setGlobalToast}
                />
            )}
            {tab === 'tickets' && (
                <MyTicketsTab
                    accountAddress={accountAddress}
                    nft={nft}
                    getTokenName={getTokenName}
                    getTokenDecimals={getTokenDecimals}
                />
            )}
            {tab === 'pending' && (
                <Card title="In-flight draws" reload={watcher.reload}>
                    <PendingDrawList
                        entries={watcher.watched}
                        onClaimTimedOut={async (seq) => {
                            try {
                                const [tx, status] = await sc.claimTimedOutDraw(BigInt(seq));
                                if (tx && status === 'success') {
                                    setGlobalToast({ status: 'success', subTitle: 'Claim refund', message: 'Refund submitted' });
                                    watcher.forget(seq);
                                }
                            } catch (e) { setGlobalToast({ status: 'error', subTitle: 'Claim refund', message: e?.shortMessage || e?.message || 'failed' }); }
                        }}
                        onClaimFailed={async (seq) => {
                            try {
                                const [tx, status] = await sc.claimFailedDraw(BigInt(seq));
                                if (tx && status === 'success') {
                                    setGlobalToast({ status: 'success', subTitle: 'Claim failed', message: 'Refund submitted' });
                                    watcher.forget(seq);
                                }
                            } catch (e) { setGlobalToast({ status: 'error', subTitle: 'Claim failed', message: e?.shortMessage || e?.message || 'failed' }); }
                        }}
                        onForget={watcher.forget}
                        txExplorer={txExplorer}
                        showEmpty
                    />
                </Card>
            )}
            {tab === 'payouts' && (
                <PendingPayoutsTab
                    accountAddress={accountAddress}
                    sc={sc}
                    getTokenName={getTokenName}
                    getTokenDecimals={getTokenDecimals}
                    setGlobalToast={setGlobalToast}
                />
            )}
        </div>
    );
}

/* ============== My Cards ============== */

function MyCardsTab({ accountAddress, config, nft, sc, fee, watcher, getTokenName, getTokenDecimals, setGlobalToast }) {
    const [groups, setGroups] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [actionBusy, setActionBusy] = useState(false);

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
            setGroups(overviews.filter((g) => g.balance > 0n));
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
            setGlobalToast({ status: 'error', subTitle: 'Draw', message: 'Entropy fee not loaded yet' });
            return;
        }
        const qty = balance > BigInt(MaxDrawQuantity) ? BigInt(MaxDrawQuantity) : balance;
        setActionBusy(true);
        try {
            const result = await sc.draw(tokenId, qty, { fee: fee.fee, feeBudget: fee.withBuffer });
            const tx = Array.isArray(result) ? result[0] : result;
            const status = Array.isArray(result) ? result[1] : null;
            if (tx && status === 'success') {
                const coinName = getTokenName(card.payToken) || (card.isEth ? 'ETH' : 'USD');
                const decimals = getTokenDecimals(card.payToken) ?? 18;
                await persistPendingFromReceipt({
                    config, txHash: tx, addPending: watcher.addPending, kind: 'draw',
                    paidFeeWei: fee.withBuffer, fallbackTokenId: tokenId, fallbackQuantity: Number(qty),
                    coin: { payToken: card.payToken, decimals, name: coinName },
                });
                setGlobalToast({ status: 'success', subTitle: 'Draw', message: 'Request sent. Track progress in the In-flight Draws tab.' });
                refresh();
            }
        } catch (e) {
            setGlobalToast({ status: 'error', subTitle: 'Draw', message: e?.shortMessage || e?.message || 'failed' });
        } finally {
            setActionBusy(false);
        }
    };

    if (loading && groups.length === 0) return <Card title="My Cards"><div className="py-8 text-center text-fg-muted text-sm">Loading…</div></Card>;
    if (error) return <Card title="My Cards"><div className="py-3 px-3 text-xs text-warning bg-warning/10 border border-warning/30 rounded-md">{error}</div></Card>;
    if (groups.length === 0) {
        return (
            <Card title="My Cards" reload={refresh}>
                <div className="py-12 text-center">
                    <Layers className="mx-auto mb-3 text-fg-muted" size={28} />
                    <p className="text-sm text-fg-secondary">No unburned cards.</p>
                    <p className="text-xs text-fg-muted mt-1">
                        Buy some at <Link href="/launch/scratchcard/explore" className="underline hover:text-fg">Explore</Link>.
                    </p>
                </div>
            </Card>
        );
    }
    return (
        <Card title="My Cards" subTitle={`${groups.length} kind${groups.length === 1 ? '' : 's'}`} reload={refresh}>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {groups.map(({ tokenId, ov, balance }) => {
                    const card = ov.card;
                    const status = getCardStatus(card);
                    const coinName = getTokenName(card.payToken) || (card.isEth ? 'ETH' : 'USD');
                    const decimals = getTokenDecimals(card.payToken) ?? 18;
                    const fmt = (u) => formatAmount(BigInt(u ?? 0), decimals);
                    return (
                        <div key={tokenId.toString()} className="rounded-lg border border-border-subtle bg-white/[0.02] flex flex-col">
                            <div className="p-3 pb-2"><CardArtwork card={card} coinName={coinName} formatAmount={fmt} /></div>
                            <div className="px-4 pb-3 flex flex-col gap-2">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="min-w-0">
                                        <div className="text-sm font-semibold truncate">{card.name || `Card #${tokenId}`}</div>
                                        <div className="text-[0.7rem] text-fg-muted font-mono">#{tokenId.toString()}</div>
                                    </div>
                                    <CardStatusBadge status={status} />
                                </div>
                                <div className="text-xs text-fg-muted">
                                    Held: <span className="font-mono text-fg-secondary">{balance.toString()}</span> · Top prize:{' '}
                                    <span className="font-mono text-fg-secondary">{fmt(topPrize(card.awards))} {coinName}</span>
                                </div>
                                <div className="flex items-center gap-2 flex-wrap mt-1">
                                    <WriteBtn
                                        action={() => onDraw(tokenId, balance, card)}
                                        isLoading={actionBusy}
                                        variant="primary"
                                        size="sm"
                                    >
                                        <Sparkles size={12} /> Draw {balance > BigInt(MaxDrawQuantity) ? MaxDrawQuantity : balance.toString()}
                                    </WriteBtn>
                                    <Link
                                        href={`/launch/scratchcard/card/?tokenId=${tokenId.toString()}`}
                                        className="text-xs text-accent-cyan hover:underline inline-flex items-center gap-1"
                                    >
                                        Open detail <ChevronRight size={12} />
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

function MyTicketsTab({ accountAddress, nft, getTokenName, getTokenDecimals }) {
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

    if (loading && tickets.length === 0) return <Card title="My Tickets"><div className="py-8 text-center text-fg-muted text-sm">Loading…</div></Card>;
    if (error) return <Card title="My Tickets"><div className="py-3 px-3 text-xs text-warning bg-warning/10 border border-warning/30 rounded-md">{error}</div></Card>;

    return (
        <Card title="My Tickets" subTitle={`${tickets.length} ticket${tickets.length === 1 ? '' : 's'}`} reload={refresh}>
            <div className="mb-3 inline-flex items-center gap-1">
                {[
                    { v: 'all', label: 'All' },
                    { v: 'winning', label: 'Winning only' },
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
                    <p className="text-sm text-fg-secondary">{filter === 'winning' ? 'No winning tickets yet.' : 'No tickets yet.'}</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {filtered.map((t) => {
                        const card = t.card;
                        const bonus = BigInt(t.bonus ?? 0);
                        const decimals = getTokenDecimals(card.payToken) ?? 18;
                        const coinName = getTokenName(card.payToken) || (card.isEth ? 'ETH' : 'USD');
                        const fmt = (u) => formatAmount(BigInt(u ?? 0), decimals);
                        const isWinning = bonus > 0n;
                        return (
                            <div key={t.tokenId.toString()} className={cn(
                                'rounded-lg border p-3 flex flex-col gap-2',
                                isWinning ? 'border-success/40 bg-success/5' : 'border-border-subtle bg-bg-overlay/30',
                            )}>
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="min-w-0">
                                        <div className="text-sm font-semibold truncate">{card.name || `Card #${card.tokenId}`}</div>
                                        <div className="text-[0.7rem] text-fg-muted font-mono">ticket #{t.tokenId.toString()}</div>
                                    </div>
                                    {isWinning ? (
                                        <span className="text-[0.7rem] text-success font-mono uppercase tracking-wider">Winner</span>
                                    ) : (
                                        <span className="text-[0.7rem] text-fg-muted font-mono uppercase tracking-wider">Empty</span>
                                    )}
                                </div>
                                <div className="h-20">
                                    <ScratchOverlay label={isWinning ? 'Reveal prize' : 'Reveal'}>
                                        <div className="w-full h-full rounded-md flex items-center justify-center">
                                            <span className={cn('font-mono text-2xl', isWinning ? 'text-success' : 'text-fg-muted')}>
                                                {isWinning ? `${fmt(bonus)} ${coinName}` : 'No prize'}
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

function PendingPayoutsTab({ accountAddress, sc, getTokenName, getTokenDecimals, setGlobalToast }) {
    const [stable, setStable] = useState({ amount: 0n, coin: '' });
    const [eth, setEth] = useState({ amount: 0n, coin: '' });
    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState(false);

    const refresh = useCallback(async () => {
        setLoading(true);
        try {
            const [s, sCoin, e, eCoin] = await Promise.all([
                sc.pendingPayoutOf(accountAddress, false),
                sc.pendingPayoutCoinOf(accountAddress, false),
                sc.pendingPayoutOf(accountAddress, true),
                sc.pendingPayoutCoinOf(accountAddress, true),
            ]);
            setStable({ amount: BigInt(s ?? 0), coin: sCoin });
            setEth({ amount: BigInt(e ?? 0), coin: eCoin });
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    }, [accountAddress, sc]);

    useEffect(() => { refresh(); }, [refresh]);

    const claim = async (isEth) => {
        setBusy(true);
        try {
            const [tx, status] = await sc.claimPayout(isEth);
            if (tx && status === 'success') {
                setGlobalToast({ status: 'success', subTitle: 'Claim payout', message: 'Refund submitted' });
                refresh();
            }
        } catch (e) {
            setGlobalToast({ status: 'error', subTitle: 'Claim payout', message: e?.shortMessage || e?.message || 'failed' });
        } finally {
            setBusy(false);
        }
    };

    const totalNonzero = stable.amount > 0n || eth.amount > 0n;

    return (
        <Card title="Pending payouts" reload={refresh}>
            <div className="text-xs text-fg-muted mb-4 leading-relaxed flex items-start gap-2">
                <AlertCircle size={12} className="mt-0.5 shrink-0" />
                <span>
                    Push transfers from the contract (won bonus or claimed refund) sometimes fail when the
                    recipient is a smart-account / multi-sig that can&apos;t auto-receive. The contract records
                    the debt here for you to pull manually. EOAs almost never see anything in this list.
                </span>
            </div>
            {loading && !totalNonzero && (
                <div className="py-6 text-center text-fg-muted text-sm">Loading…</div>
            )}
            {!loading && !totalNonzero && (
                <div className="py-8 text-center">
                    <Coins className="mx-auto mb-2 text-fg-muted" size={24} />
                    <p className="text-sm text-fg-muted">No pending payouts.</p>
                </div>
            )}
            {totalNonzero && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {stable.amount > 0n && (
                        <PayoutRow
                            label="Stablecoin"
                            amount={stable.amount}
                            coinAddr={stable.coin}
                            getTokenName={getTokenName}
                            getTokenDecimals={getTokenDecimals}
                            onClaim={() => claim(false)}
                            busy={busy}
                        />
                    )}
                    {eth.amount > 0n && (
                        <PayoutRow
                            label="ETH side"
                            amount={eth.amount}
                            coinAddr={eth.coin}
                            getTokenName={getTokenName}
                            getTokenDecimals={getTokenDecimals}
                            onClaim={() => claim(true)}
                            busy={busy}
                        />
                    )}
                </div>
            )}
        </Card>
    );
}

function PayoutRow({ label, amount, coinAddr, getTokenName, getTokenDecimals, onClaim, busy }) {
    const coinName = getTokenName(coinAddr) || '—';
    const decimals = getTokenDecimals(coinAddr) ?? 18;
    const fmt = (u) => formatAmount(BigInt(u ?? 0), decimals);
    return (
        <div className="rounded-md border border-warning/40 bg-warning/5 p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
                <span className="text-xs uppercase tracking-wider text-warning">{label}</span>
                <span className="text-[0.7rem] text-fg-muted font-mono">{coinName}</span>
            </div>
            <div className="text-lg font-mono">{fmt(amount)} {coinName}</div>
            <WriteBtn action={onClaim} isLoading={busy} variant="primary" size="sm">
                Claim
            </WriteBtn>
        </div>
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
