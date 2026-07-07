'use client';

import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAccount } from 'wagmi';
import { useTranslations } from 'next-intl';
import { Ticket as TicketIcon, Coins, AlertCircle } from 'lucide-react';

import Card from '@/launch/components/card';
import WriteBtn from '@/launch/components/writeBtn';
import { cn } from '@/lib/cn';

import useAddress from '@/launch/hooks/address';
import useScratchCardNFT from '@/launch/hooks/contracts/ScratchCardNFT';
import useScratchCardPrizePool from '@/launch/hooks/contracts/ScratchCardPrizePool';
import { formatAmount } from '@/launch/hooks/globalVars';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';

import ScratchOverlay from '@/launch/scratchcard/components/ScratchOverlay';

import { chunkedAll } from '@/launch/scratchcard/lib/rpcChunk';

const RPC_CONCURRENCY = 20;

export default function ScratchCardMyTicket() {
    const t = useTranslations('ScratchCard');
    const { address: accountAddress, isConnected } = useAccount();
    const { ScratchCardContractAddress, getTokenName, getTokenDecimals } = useAddress();
    const setGlobalToast = useContext(SetGlobalToastContext);

    const nft = useScratchCardNFT();
    const scPool = useScratchCardPrizePool();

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

    return (
        <div className="py-2 space-y-4">
            <PendingPayouts
                t={t}
                accountAddress={accountAddress}
                scPool={scPool}
                setGlobalToast={setGlobalToast}
            />
            <MyTickets
                t={t}
                accountAddress={accountAddress}
                nft={nft}
                getTokenName={getTokenName}
                getTokenDecimals={getTokenDecimals}
            />
        </div>
    );
}

/* ============== Pending Payouts ============== */

function PendingPayouts({ t, accountAddress, scPool, setGlobalToast }) {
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

/* ============== My Tickets ============== */

function MyTickets({ t, accountAddress, nft, getTokenName, getTokenDecimals }) {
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
                        // ticket.bonus is stored in WHOLE tokens (the award prize count the contract
                        // scales by 10**decimals at payout via getAmount — see PrizePool.payBonus).
                        // Format it as a whole-token amount (scale up then format), mirroring the
                        // card page's fmtWhole. Formatting the raw whole value as wei would show
                        // "0.000…001" dust for a 1-token prize.
                        const fmt = (u) => formatAmount(BigInt(u ?? 0) * (10n ** BigInt(decimals)), decimals);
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
