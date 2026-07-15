'use client';

import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAccount, useChainId, useConfig } from 'wagmi';
import { getTransactionReceipt } from 'wagmi/actions';
import { decodeEventLog } from 'viem';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Layers, Ticket as TicketIcon, Loader2, Coins, AlertCircle } from 'lucide-react';

import Card from '@/launch/components/card';
import AssetAddress from '@/launch/components/assetAddress';
import WriteBtn from '@/launch/components/writeBtn';
import { cn } from '@/lib/cn';

import useAddress from '@/launch/hooks/address';
import useScratchCard from '@/launch/hooks/contracts/ScratchCard';
import useScratchCardNFT from '@/launch/hooks/contracts/ScratchCardNFT';
import useScratchCardPrizePool from '@/launch/hooks/contracts/ScratchCardPrizePool';
import useDrawWatcher from '@/launch/scratchcard/hooks/useDrawWatcher';
import useDrawActions from '@/launch/hooks/useDrawActions';
import useEntropyFee from '@/launch/scratchcard/hooks/useEntropyFee';
import { formatAmount, getTxUrl } from '@/launch/hooks/globalVars';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';

import { persistPendingFromReceipt } from '@/launch/lib/drawReceipt';
import { chunkedAll } from '@/launch/lib/rpcChunk';

import ScratchCardABI from '@/abi/ScratchCard.json';
import ScratchCardNFTABI from '@/abi/ScratchCardNFT.json';
import ScratchCardPrizePoolABI from '@/abi/ScratchCardPrizePool.json';

import { getCardStatus } from '@/launch/scratchcard/components/CardStatusBadge';
import PendingDrawList from '@/launch/scratchcard/components/PendingDrawList';
import ViewToggle from '@/launch/components/collection/ViewToggle';
import CollectionView, { DEFAULT_GRID } from '@/launch/components/collection/CollectionView';

import WaitingCardCard from './WaitingCardCard';
import WaitingCardTable from './WaitingCardTable';
import DrawnTicketCard from './DrawnTicketCard';
import DrawnTicketTable from './DrawnTicketTable';
import { FILTERS, parseTabParam, drawingEntries, resolvedSeqs, hasOtherInFlight, counts } from '../lib/cardHubStatus';
import { MAX_CONFIRM_ATTEMPTS } from '@/launch/lib/drawStatus';

const RPC_CONCURRENCY = 20;

/**
 * 我的刮刮卡 hub — three-filter (waiting / Drawing / Drawn) view merging the old
 * my-cards + my-tickets pages (openspec change: scratchcard-draw-reveal-redesign).
 *
 * The three filters map to three DISJOINT data sources (see lib/cardHubStatus):
 *   - waiting : held Cards
 *   - Drawing : in-flight draw seqs (watcher.watched, not yet 'drawn')
 *   - Drawn   : minted Ticket NFTs
 */
export default function CardHub() {
    const t = useTranslations('ScratchCard');
    const config = useConfig();
    const chainId = useChainId();
    const { address: accountAddress } = useAccount();
    const setGlobalToast = useContext(SetGlobalToastContext);
    const {
        ScratchCardContractAddress, ScratchCardPrizePoolContractAddress,
        ScratchCardNFTContractAddress,
        entropyAddress, entropyProvider, getTokenName, getTokenDecimals,
    } = useAddress();

    const sc = useScratchCard();
    const nft = useScratchCardNFT();
    const scPool = useScratchCardPrizePool();
    const fee = useEntropyFee({ enabled: !!ScratchCardContractAddress });
    const watcher = useDrawWatcher({ enabled: !!ScratchCardContractAddress });
    const actions = useDrawActions({
        contractAddress: ScratchCardContractAddress,
        abi: [...ScratchCardABI, ...ScratchCardNFTABI],
        entropyAddress, entropyProvider,
        payoutAddress: ScratchCardPrizePoolContractAddress,
        payoutAbi: ScratchCardPrizePoolABI,
        feeFn: 'getEntropyFee',
    });

    // ---- filter (deep-link via ?tab=, default waiting) ----
    const searchParams = useSearchParams();
    const [filter, setFilter] = useState(() => parseTabParam(searchParams?.get('tab')));
    const filterRef = useRef(filter);
    filterRef.current = filter;

    // grid ↔ list view toggle (shared across all three tabs; persists nothing).
    const [view, setView] = useState('grid');

    // ---- waiting (held cards) ----
    const [groups, setGroups] = useState([]);
    const [waitingSvg, setWaitingSvg] = useState({});
    const [waitingLoading, setWaitingLoading] = useState(false);

    // ---- drawn (minted tickets) — heavy list lazy-loaded; cheap count eager for the badge (F-C) ----
    const [tickets, setTickets] = useState([]);
    const [drawnSvg, setDrawnSvg] = useState({});
    const [drawnLoading, setDrawnLoading] = useState(false);
    const [drawnLoaded, setDrawnLoaded] = useState(false);
    const [drawnCount, setDrawnCount] = useState(0);   // cheap balanceOfTickets count for the tab badge
    // refs for the finalize effect (avoid stale-closure reads of loaded-state / count)
    const drawnLoadedRef = useRef(false);
    drawnLoadedRef.current = drawnLoaded;
    const ticketsCountRef = useRef(0);
    ticketsCountRef.current = tickets.length;

    // ---- payouts ----
    const [payout, setPayout] = useState(0n);

    const [openGateTokenId, setOpenGateTokenId] = useState(null);
    const [actionBusy, setActionBusy] = useState(false);
    const [recoverBusy, setRecoverBusy] = useState(false);
    // Stable identity so WaitingCardCard's Modal scroll-lock effect doesn't churn each render.
    const closeGate = useCallback(() => setOpenGateTokenId(null), []);

    const toast = useCallback(
        (status, subKey, msgKey, msg) => setGlobalToast?.({ status, subTitle: t(subKey), message: msg ?? t(msgKey) }),
        [setGlobalToast, t],
    );

    // ================= loaders =================

    const loadWaiting = useCallback(async () => {
        if (!accountAddress || !ScratchCardContractAddress) { setGroups([]); return; }
        setWaitingLoading(true);
        try {
            const len = Number(await nft.balanceOfCards(accountAddress));
            if (len === 0) { setGroups([]); return; }
            const ids = await chunkedAll(
                Array.from({ length: len }, (_, i) => BigInt(i)),
                RPC_CONCURRENCY,
                (i) => nft.tokenOfOwnerByIndexOfCards(accountAddress, i),
            );
            const uniq = Array.from(new Set(ids.map((x) => x.toString())));
            const overviews = await chunkedAll(uniq, RPC_CONCURRENCY, async (idStr) => {
                const tokenId = BigInt(idStr);
                const [ov, bal] = await Promise.all([
                    sc.getCardOverview(tokenId),
                    nft.balanceOf(accountAddress, tokenId),
                ]);
                return { tokenId, ov, balance: BigInt(bal ?? 0), status: getCardStatus(ov?.card) };
            });
            const held = overviews.filter((g) => g.balance > 0n);
            setGroups(held);
            try {
                const heldIds = held.map((g) => g.tokenId);
                const svgs = await chunkedAll(heldIds, RPC_CONCURRENCY, async (id) => {
                    try { return await nft.getNftSVG(id); } catch { return null; }
                });
                const map = {};
                heldIds.forEach((id, i) => {
                    if (svgs[i]) map[id.toString()] = `data:image/svg+xml;base64,${Buffer.from(svgs[i]).toString('base64')}`;
                });
                setWaitingSvg(map);
            } catch { /* artwork non-critical */ }
        } finally {
            setWaitingLoading(false);
        }
    }, [accountAddress, ScratchCardContractAddress, nft, sc]);

    // Load the full drawn list + SVGs. Returns the on-chain ticket count so the finalize
    // effect can gate forget() on confirmed growth (F-B). Does NOT blank an already-loaded
    // non-empty list on a transient stale 0 read (F11 / F-B) — tickets only ever grow.
    const loadDrawn = useCallback(async () => {
        if (!accountAddress || !ScratchCardContractAddress) { setTickets([]); setDrawnCount(0); return 0; }
        setDrawnLoading(true);
        try {
            const len = Number(await nft.balanceOfTickets(accountAddress));
            setDrawnCount(len);
            if (len === 0) {
                // Only blank on the very first load; a post-load 0 is a stale/transient read
                // (tickets are never burned) → keep the existing list, don't strand it.
                if (!drawnLoadedRef.current) setTickets([]);
                setDrawnLoaded(true);
                return len;
            }
            const ids = await chunkedAll(
                Array.from({ length: len }, (_, i) => BigInt(i)),
                RPC_CONCURRENCY,
                (i) => nft.tokenOfOwnerByIndexOfTickets(accountAddress, i),
            );
            const tk = await chunkedAll(ids, RPC_CONCURRENCY, (id) => nft.getTicket(id));
            const enriched = tk.map((x, i) => ({ ...x, tokenId: ids[i] }));
            setTickets(enriched);
            setDrawnLoaded(true);
            try {
                const svgs = await chunkedAll(ids, RPC_CONCURRENCY, async (id) => {
                    try { return await nft.getNftSVG(id); } catch { return null; }
                });
                const map = {};
                ids.forEach((id, i) => {
                    if (svgs[i]) map[id.toString()] = `data:image/svg+xml;base64,${Buffer.from(svgs[i]).toString('base64')}`;
                });
                setDrawnSvg(map);
            } catch { /* artwork non-critical */ }
            return len;
        } finally {
            setDrawnLoading(false);
        }
    }, [accountAddress, ScratchCardContractAddress, nft]);

    // Cheap eager count for the Drawn tab badge (F-C) — no getTicket/getNftSVG fan-out.
    const loadDrawnCount = useCallback(async () => {
        if (!accountAddress || !ScratchCardContractAddress) { setDrawnCount(0); return; }
        try { setDrawnCount(Number(await nft.balanceOfTickets(accountAddress))); } catch { /* badge best-effort */ }
    }, [accountAddress, ScratchCardContractAddress, nft]);

    const loadPayout = useCallback(async () => {
        if (!accountAddress) return;
        try { setPayout(BigInt((await scPool.pendingPayoutOf(accountAddress)) ?? 0)); } catch { /* ignore */ }
    }, [accountAddress, scPool]);

    // initial: waiting + payouts + cheap drawn count always; heavy drawn list lazily on first visit.
    useEffect(() => { loadWaiting(); loadPayout(); loadDrawnCount(); }, [loadWaiting, loadPayout, loadDrawnCount]);
    useEffect(() => {
        if (filter === 'drawn' && !drawnLoaded) loadDrawn();
    }, [filter, drawnLoaded, loadDrawn]);

    // ============ finalize (settling/drawn) auto-refresh + conditional switch (F6/F10/F11) ============
    // Keyed on the RESOLVED set (status 'drawn' OR 'settling' = on-chain request gone), so the drawn
    // transition + auto-switch fire off `exists===false` — NOT the getLogs RequestFulfilled match,
    // which can lag on some RPCs/local chains and used to strand a completed draw in the old "unknown"
    // (Syncing…) tile. Retry-safe: watcher.watched changes identity each 5s poll, so a transient failed
    // confirm re-attempts next tick (guarded by settleBusyRef against concurrent loadDrawn). Like
    // lottery's mirror, but scratchcard also setFilter (guarded against stale-closure focus theft).
    const watchedRef = useRef(watcher.watched);
    watchedRef.current = watcher.watched;
    const settleBusyRef = useRef(false);
    // Per-seq confirm-attempt counter — bounds the count-grew wait (see MAX_CONFIRM_ATTEMPTS).
    const confirmAttemptsRef = useRef(new Map());

    useEffect(() => {
        const resolved = resolvedSeqs(watchedRef.current);
        if (resolved.length === 0) { confirmAttemptsRef.current.clear(); return; }
        if (settleBusyRef.current) return;
        const beforeCount = ticketsCountRef.current;
        settleBusyRef.current = true;
        (async () => {
            try {
                try { await sc.invalidateContractReads(); } catch { /* best-effort */ }
                let freshCount;
                try {
                    freshCount = await loadDrawn();
                } catch {
                    return;                 // F11: refresh failed → keep seqs, next poll retries; don't blank
                }
                // F-B: prefer to forget a resolved seq only after its minted ticket is confirmed on-chain
                // (the drawn count grew), so the Drawing tile never vanishes before the ticket shows in
                // Drawn. BUT bound the wait: after MAX_CONFIRM_ATTEMPTS polls with no growth the entry is
                // either already-counted (Drawn tab was loaded before this baseline) or an orphan (e.g. a
                // local-chain reset left a stale seq), so forget it to stop a perpetual "Finalizing…" tile
                // + 5s loadDrawn churn. `settling`/`drawn` is terminal, so a bounded clear can't drop a
                // still-pending draw. Only steal focus to Drawn on an ACTUAL confirm (grew), never a timeout-clear.
                const grew = freshCount > beforeCount;
                const attempts = confirmAttemptsRef.current;
                const toForget = [];
                for (const seq of resolved) {
                    const n = (attempts.get(seq) ?? 0) + 1;
                    attempts.set(seq, n);
                    if (grew || n >= MAX_CONFIRM_ATTEMPTS) toForget.push(seq);
                }
                if (toForget.length === 0) return;   // ticket not visible yet → retry next poll (bounded)
                toForget.forEach((seq) => { watcher.forget(seq); attempts.delete(seq); });
                // F6/F10: only switch to drawn on a real confirm (grew) AND if the user is still on drawing
                // AND this was the last in-flight draw. A bounded timeout-clear (orphan/already-counted) must
                // NOT yank focus. hasOtherInFlight excludes `toForget` by seq (correct before watchedRef updates).
                if (grew && filterRef.current === 'drawing' && !hasOtherInFlight(watchedRef.current, toForget)) {
                    setFilter('drawn');
                }
            } finally {
                settleBusyRef.current = false;
            }
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [watcher.watched]);

    // ================= draw (from a waiting card's DrawGate) =================
    const coinFor = useCallback((card) => {
        const payToken = card?.payToken;
        return { payToken: payToken ?? null, decimals: getTokenDecimals(payToken) ?? 18, name: getTokenName(payToken) || 'GLC' };
    }, [getTokenName, getTokenDecimals]);

    // Returns true when the draw was submitted (DrawGate then lets the parent close + switch).
    const onDraw = useCallback(async (tokenId, qty) => {
        if (actionBusy) return false;
        setActionBusy(true);
        try {
            const group = groups.find((g) => g.tokenId === tokenId);
            const coin = coinFor(group?.ov?.card);
            // Omit fee/feeBudget → fresh entropy quote at submit (design D6). sc.draw invalidates on success.
            const [tx, status, meta] = await sc.draw(tokenId, BigInt(qty));
            if (!tx || status !== 'success') return false;
            const persisted = await persistPendingFromReceipt({
                config, txHash: tx, abi: ScratchCardABI, eventName: 'ScratchCardDrawRequested',
                addPending: watcher.addPending, kind: 'draw',
                userRandomNumber: meta?.userRandomNumber, entropyProvider,
                paidFeeWei: meta?.value, fallbackTokenId: tokenId, fallbackQuantity: qty,
                coin,
            });
            // optimistic waiting decrement (F: burnCardForDraw already reduced on-chain balance)
            setGroups((prev) => prev
                .map((g) => (g.tokenId === tokenId ? { ...g, balance: g.balance - BigInt(qty) } : g))
                .filter((g) => g.balance > 0n));
            setOpenGateTokenId(null);
            if (persisted) {
                toast('success', 'mine.drawToastSubTitle', 'mine.drawSuccess');
                setFilter('drawing');
            } else {
                // F12: seq untracked → self-heal via the on-chain drawn tab, not an empty drawing tab.
                toast('success', 'mine.drawToastSubTitle', 'mine.drawRequestedUntracked');
                setDrawnLoaded(false);
                setFilter('drawn');
            }
            return true;
        } catch (e) {
            toast('error', 'mine.drawToastSubTitle', null, e?.shortMessage || e?.message || t('mine.claimGenericFailure'));
            return false;
        } finally {
            setActionBusy(false);
        }
    }, [actionBusy, groups, coinFor, sc, config, watcher, entropyProvider, t, toast]);

    // ================= reveal / retry (Drawing tab recovery) =================
    const onReveal = useCallback(async (entry) => {
        setRecoverBusy(true);
        try {
            const [tx, status] = await actions.reveal(entry);
            if (tx && status === 'success') {
                toast('success', 'mine.inflightTitle', 'mine.drawSuccess');
                watcher.forget(entry.seq);
                watcher.reload();
            }
        } catch (e) {
            toast('error', 'mine.inflightTitle', null, e?.shortMessage || e?.message || t('mine.claimGenericFailure'));
        } finally {
            setRecoverBusy(false);
        }
    }, [actions, watcher, t, toast]);

    const onRetry = useCallback(async (entry) => {
        setRecoverBusy(true);
        try {
            const [tx, status, meta] = await actions.retry(entry.seq);
            if (tx && status === 'success') {
                let newSeq;
                try {
                    const receipt = await getTransactionReceipt(config, { hash: tx });
                    for (const log of receipt.logs) {
                        try {
                            const dec = decodeEventLog({ abi: ScratchCardABI, data: log.data, topics: log.topics, eventName: 'RequestRetried', strict: false });
                            if (dec?.eventName === 'RequestRetried' && dec.args?.newSequenceNumber != null) { newSeq = dec.args.newSequenceNumber.toString(); break; }
                        } catch { /* not this event */ }
                    }
                } catch { /* best-effort */ }
                watcher.forget(entry.seq);
                if (newSeq) {
                    watcher.addPending({
                        ...entry, seq: newSeq, requestedAt: Math.floor(Date.now() / 1000),
                        userRandomNumber: meta?.newUserRandomNumber ?? entry.userRandomNumber,
                        entropyProvider: entry.entropyProvider ?? entropyProvider, kind: 'retry',
                    });
                }
                toast('success', 'mine.inflightTitle', 'mine.drawSuccess');
                watcher.reload();
            }
        } catch (e) {
            toast('error', 'mine.inflightTitle', null, e?.shortMessage || e?.message || t('mine.claimGenericFailure'));
        } finally {
            setRecoverBusy(false);
        }
    }, [actions, watcher, config, entropyProvider, t, toast]);

    const onClaimPayout = useCallback(async () => {
        setRecoverBusy(true);
        try {
            const [tx, status] = await scPool.claimPayout();
            if (tx && status === 'success') { toast('success', 'mine.claimPayoutSubTitle', 'mine.claimRefundSuccess'); loadPayout(); }
        } catch (e) {
            toast('error', 'mine.claimPayoutSubTitle', null, e?.shortMessage || e?.message || t('mine.claimGenericFailure'));
        } finally {
            setRecoverBusy(false);
        }
    }, [scPool, loadPayout, t, toast]);

    // ================= derived =================
    const drawing = useMemo(() => drawingEntries(watcher.watched), [watcher.watched]);
    const tabCounts = useMemo(() => {
        const c = counts({ waiting: groups, watched: watcher.watched, drawn: tickets });
        // Drawn badge: once the heavy list is loaded tickets.length is authoritative; before that,
        // use the cheap eager balanceOfTickets count so it isn't under-reported as 0 (F-C).
        return { ...c, drawn: drawnLoaded ? tickets.length : drawnCount };
    }, [groups, watcher.watched, tickets, drawnLoaded, drawnCount]);
    const txExplorer = (hash) => getTxUrl(chainId, hash);

    const filterLabel = { waiting: t('mine.filterWaiting'), drawing: t('mine.filterDrawing'), drawn: t('mine.filterDrawn') };

    return (
        <div className="py-2 space-y-4">
            {payout > 0n && (
                <div className="rounded-md border border-warning/40 bg-warning/5 p-3 flex items-center justify-between gap-3 flex-wrap">
                    <span className="text-sm text-warning inline-flex items-center gap-2">
                        <AlertCircle size={14} />
                        {t('mine.payouts.title')}: <span data-testid="pending-payout-amount" className="font-mono">{formatAmount(payout, 18)} GLC</span>
                    </span>
                    <WriteBtn dataTestId="action-claim-payout" action={onClaimPayout} isLoading={recoverBusy} variant="primary" size="sm">
                        {t('common.claim')}
                    </WriteBtn>
                </div>
            )}

            <Card title={t('mine.pageTitle')} reload={filter === 'drawn' ? loadDrawn : loadWaiting}>
                <AssetAddress label={t('mine.nftLabel')} address={ScratchCardNFTContractAddress} />

                {/* filter tabs + grid/list view toggle */}
                <div className="mb-3 flex items-center gap-2 flex-wrap">
                    <div className="inline-flex items-center gap-1" role="tablist">
                        {FILTERS.map((v) => (
                            <button
                                key={v}
                                type="button"
                                role="tab"
                                data-testid={`card-filter-${v}`}
                                aria-selected={filter === v}
                                data-active={filter === v ? 'true' : undefined}
                                onClick={() => setFilter(v)}
                                className={cn(
                                    'px-2.5 py-1 rounded text-xs',
                                    filter === v
                                        ? 'text-fg bg-bg-overlay shadow-[inset_0_0_0_1px_var(--border-subtle)]'
                                        : 'text-fg-secondary hover:text-fg hover:bg-bg-overlay/60',
                                )}
                            >
                                {filterLabel[v]} <span className="font-mono text-fg-muted">({tabCounts[v]})</span>
                            </button>
                        ))}
                    </div>
                    <div className="ml-auto">
                        <ViewToggle current={view} onChange={setView} gridTitle={t('explore.viewGrid')} listTitle={t('explore.viewList')} />
                    </div>
                </div>

                {filter === 'waiting' && (
                    <WaitingList
                        t={t}
                        view={view}
                        loading={waitingLoading}
                        groups={groups}
                        svgById={waitingSvg}
                        getTokenName={getTokenName}
                        fee={fee}
                        openGateTokenId={openGateTokenId}
                        onOpenGate={setOpenGateTokenId}
                        onCloseGate={closeGate}
                        onDraw={onDraw}
                    />
                )}

                {filter === 'drawing' && (
                    drawing.length === 0
                        ? <EmptyState icon={Layers} text={t('mine.drawingEmpty')} />
                        : <PendingDrawList
                            entries={drawing}
                            view={view}
                            resetKey="drawing"
                            onReveal={onReveal}
                            onRetry={onRetry}
                            onForget={watcher.forget}
                            busy={recoverBusy}
                            txExplorer={txExplorer}
                        />
                )}

                {filter === 'drawn' && (
                    <DrawnList
                        t={t}
                        view={view}
                        loading={drawnLoading}
                        tickets={tickets}
                        svgById={drawnSvg}
                        getTokenName={getTokenName}
                        getTokenDecimals={getTokenDecimals}
                        payout={payout}
                        claimBusy={recoverBusy}
                        onClaimPayout={onClaimPayout}
                    />
                )}
            </Card>
        </div>
    );
}

function WaitingList({ t, view, loading, groups, svgById, getTokenName, fee, openGateTokenId, onOpenGate, onCloseGate, onDraw }) {
    if (loading && groups.length === 0) return <Loading t={t} />;
    if (groups.length === 0) return <EmptyState icon={Layers} text={t('mine.waitingEmpty')} />;
    const cardProps = (group) => ({
        group,
        svgSrc: svgById[group.tokenId.toString()],
        coinName: getTokenName(group.ov?.card?.payToken) || 'GLC',
        fee,
        gateOpen: openGateTokenId != null && openGateTokenId === group.tokenId,
        onOpenGate,
        onCloseGate,
        onDraw,
    });
    return (
        <CollectionView
            items={groups}
            view={view}
            resetKey="waiting"
            gridClassName={DEFAULT_GRID}
            keyOf={(group) => group.tokenId.toString()}
            renderGridItem={(group) => <WaitingCardCard {...cardProps(group)} />}
            renderList={(rows) => (
                <WaitingCardTable
                    rows={rows}
                    svgById={svgById}
                    getTokenName={getTokenName}
                    fee={fee}
                    openGateTokenId={openGateTokenId}
                    onOpenGate={onOpenGate}
                    onCloseGate={onCloseGate}
                    onDraw={onDraw}
                />
            )}
        />
    );
}

function DrawnList({ t, view, loading, tickets, svgById, getTokenName, getTokenDecimals, payout, claimBusy, onClaimPayout }) {
    if (loading && tickets.length === 0) return <Loading t={t} />;
    if (tickets.length === 0) return <EmptyState icon={TicketIcon} text={t('mine.drawnEmpty')} />;
    const cardProps = (ticket) => {
        const card = ticket.card;
        return {
            ticket,
            svgSrc: svgById[ticket.tokenId.toString()],
            coinName: getTokenName(card?.payToken) || 'GLC',
            decimals: getTokenDecimals(card?.payToken) ?? 18,
        };
    };
    return (
        <CollectionView
            items={tickets}
            view={view}
            resetKey="drawn"
            gridClassName={DEFAULT_GRID}
            keyOf={(ticket) => ticket.tokenId.toString()}
            renderGridItem={(ticket) => (
                <DrawnTicketCard {...cardProps(ticket)} payout={payout} claimBusy={claimBusy} onClaimPayout={onClaimPayout} />
            )}
            renderList={(rows) => (
                <DrawnTicketTable
                    rows={rows}
                    svgById={svgById}
                    getTokenName={getTokenName}
                    getTokenDecimals={getTokenDecimals}
                    payout={payout}
                    claimBusy={claimBusy}
                    onClaimPayout={onClaimPayout}
                />
            )}
        />
    );
}

function Loading({ t }) {
    return <div className="py-8 text-center text-fg-muted text-sm"><Loader2 className="inline animate-spin mr-2" size={16} />{t('mine.loading')}</div>;
}

function EmptyState({ icon: Icon, text }) {
    return (
        <div className="py-12 text-center">
            <Icon className="mx-auto mb-3 text-fg-muted" size={28} />
            <p className="text-sm text-fg-secondary">{text}</p>
        </div>
    );
}
