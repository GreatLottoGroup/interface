'use client';

import { useState, useEffect, useCallback, useContext, useMemo, useRef } from 'react'
import { useTranslations } from 'next-intl'
import { useAccount, useChainId, useConfig } from 'wagmi'
import { getTransactionReceipt } from 'wagmi/actions'
import { decodeEventLog, formatUnits } from 'viem'
import { Ticket as TicketIcon, Loader2 } from 'lucide-react'

import useAddress from '@/launch/hooks/address'
import useGreatLotto from '@/launch/hooks/contracts/GreatLotto'
import useGreatLottoNft from '@/launch/hooks/contracts/GreatLottoNft'
import usePrizePool from '@/launch/hooks/contracts/PrizePool'
import useDrawWatcher from '@/launch/hooks/useDrawWatcher'
import useDrawActions from '@/launch/hooks/useDrawActions'
import useEntropyFee from '@/launch/hooks/useEntropyFee'
import { persistPendingFromReceipt } from '@/launch/lib/drawReceipt'
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext'
import { cn } from '@/lib/cn'

import Card from '@/launch/components/card'
import AssetAddress from '@/launch/components/assetAddress'
import WriteBtn from '@/launch/components/writeBtn'
import EntropyFeeHint from '@/launch/components/EntropyFeeHint'
import { chunkedAll } from '@/launch/scratchcard/lib/rpcChunk'

import ViewToggle from '@/launch/components/collection/ViewToggle'
import CollectionView, { DEFAULT_GRID } from '@/launch/components/collection/CollectionView'
import TicketCard from './TicketCard'
import TicketTable from './TicketTable'
import { deriveTicketStatus, hasOtherInFlight, countByCoarse } from '../lib/ticketStatus'

import GreatLottoABI from '@/abi/GreatLotto.json'
import PrizePoolABI from '@/abi/PrizePool.json'

const LOTTERY_PREFIX = 'lottery:pending:'
const GLC_DECIMALS = 18
const RPC_CONCURRENCY = 20

// drawState enum (IGreatLottoNFT): 0 None, 1 Requested, 2 Drawn
const STATE = { NONE: 0, REQUESTED: 1, DRAWN: 2 }
const FILTERS = ['all', 'pending', 'drawing', 'drawn']

export default function Tickets() {
    const t = useTranslations('Lottery.myTickets')
    const config = useConfig()
    const chainId = useChainId()
    const { address: account, isConnected } = useAccount()
    const setGlobalToast = useContext(SetGlobalToastContext)
    const {
        GreatLottoContractAddress, PrizePoolContractAddress,
        GreatNftContractAddress,
        entropyAddress, entropyProvider,
    } = useAddress()

    const lotto = useGreatLotto()
    const nft = useGreatLottoNft()
    const pool = usePrizePool()
    const fee = useEntropyFee({ contractAddress: GreatLottoContractAddress, abi: GreatLottoABI, feeFn: 'getEntropyFee', enabled: !!GreatLottoContractAddress })
    const watcher = useDrawWatcher({
        contractAddress: GreatLottoContractAddress, abi: GreatLottoABI,
        requestFn: 'getRequest', timeoutFn: 'entropyTimeout',
        entropyAddress, entropyProvider, storagePrefix: LOTTERY_PREFIX,
        enabled: !!GreatLottoContractAddress,
    })
    const actions = useDrawActions({
        contractAddress: GreatLottoContractAddress, abi: GreatLottoABI,
        entropyAddress, entropyProvider,
        payoutAddress: PrizePoolContractAddress, payoutAbi: PrizePoolABI,
        feeFn: 'getEntropyFee',
    })

    const [tickets, setTickets] = useState([])
    const [srcByToken, setSrcByToken] = useState({})
    const [debtByToken, setDebtByToken] = useState({})
    const [loading, setLoading] = useState(false)
    const [busy, setBusy] = useState(false)
    const [pendingPayout, setPendingPayout] = useState(0n)
    const [filter, setFilter] = useState('all')
    const [view, setView] = useState('grid')
    // refs mirror latest state for the async drawnKey effect (avoid stale-closure reads).
    const filterRef = useRef(filter)
    filterRef.current = filter
    const watchedRef = useRef(watcher.watched)
    watchedRef.current = watcher.watched

    const toast = (status, message) => setGlobalToast?.({ status, subTitle: t('title'), message })

    const refresh = useCallback(async () => {
        if (!isConnected || !GreatLottoContractAddress) return
        setLoading(true)
        try {
            const list = await nft.listAllTicketsByOwner(account)
            const arr = Array.isArray(list) ? list : []
            setTickets(arr)

            const ids = arr.map((tk) => tk.tokenId)
            // NFT SVGs — batch, best-effort (a failed one leaves a placeholder).
            const svgs = await chunkedAll(ids, RPC_CONCURRENCY, async (id) => {
                try { return await nft.getNftSVG(id) } catch { return null }
            })
            const srcMap = {}
            ids.forEach((id, i) => {
                if (svgs[i] != null) srcMap[String(id)] = `data:image/svg+xml;base64,${Buffer.from(svgs[i]).toString('base64')}`
            })
            setSrcByToken(srcMap)

            // Debts for drawn tickets.
            const drawn = arr.filter((tk) => Number(tk.drawState) === STATE.DRAWN)
            const debts = await chunkedAll(drawn.map((tk) => tk.tokenId), RPC_CONCURRENCY, async (id) => {
                try { return BigInt((await pool.getDebt(id)) ?? 0) } catch { return 0n }
            })
            const debtMap = {}
            drawn.forEach((tk, i) => { debtMap[String(tk.tokenId)] = debts[i] ?? 0n })
            setDebtByToken(debtMap)

            try { setPendingPayout(BigInt((await pool.pendingPayoutOf(account)) ?? 0)) } catch { /* ignore */ }
        } catch (e) {
            console.error('load tickets failed', e)
            setTickets([])
        } finally {
            setLoading(false)
        }
    }, [isConnected, GreatLottoContractAddress, account, nft, pool])

    useEffect(() => { refresh() }, [refresh])

    // tokenId → watch entry (match by tokenId, NOT seq: a None ticket's seq is 0).
    // watched is newest-first (addPending unshifts), so keep the FIRST seen per tokenId — a fresh
    // re-draw must not be shadowed by a stale/orphaned older entry for the same ticket.
    const watchByToken = useMemo(() => {
        const m = new Map()
        for (const w of watcher.watched) {
            if (w.tokenId != null && !m.has(String(w.tokenId))) m.set(String(w.tokenId), w)
        }
        return m
    }, [watcher.watched])

    // GC orphaned pending entries: an entry the watcher classified 'unknown' (no on-chain request
    // exists) sitting on a ticket that is on-chain None is stale — e.g. a local chain reset left it
    // behind (bucket keyed by chainId+address, no TTL). Forget it so it can't mask 待开奖 as 开奖中.
    // Conservative: only when the ticket is loaded AND None AND the status was really classified
    // 'unknown' (not the pre-classify fallback), so genuine in-flight (drawState=1) is never touched.
    useEffect(() => {
        if (tickets.length === 0) return
        const byId = new Map(tickets.map((tk) => [String(tk.tokenId), tk]))
        for (const w of watcher.watched) {
            if (watcher.statuses[w.seq]?.status !== 'unknown') continue
            const tk = byId.get(String(w.tokenId))
            if (tk && Number(tk.drawState) === STATE.NONE) watcher.forget(w.seq)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tickets, watcher.statuses])

    // Auto-refresh when a watched draw completes: re-read getTicket so the drawn
    // numbers/prize appear without a manual reload, and forget the settled entry
    // (prevents the effect from re-firing). Keyed on the set of drawn seqs.
    const drawnKey = useMemo(
        () => watcher.watched.filter((w) => w.status === 'drawn').map((w) => w.seq).sort().join(','),
        [watcher.watched],
    )
    useEffect(() => {
        if (!drawnKey) return
        const settled = drawnKey.split(',')
        // Forget first so drawnKey clears immediately → this effect can't re-fire during the async refresh.
        settled.forEach((seq) => watcher.forget(seq))
        ;(async () => {
            // The drawn transition came from an EXTERNAL Pyth callback (no UI tx → nothing invalidated
            // the 60s-cached reads, layout.js staleTime:60_000). Force-fresh the 3-contract reads
            // (GreatLotto + NFT getTicket + PrizePool getDebt) or refresh() serves the stale
            // drawState=Requested and the card sticks at 开奖中 with no drawn numbers/prize (design D2).
            try { await lotto.invalidateContractReads?.() } catch { /* best-effort */ }
            await refresh()
            // Auto-switch to 已开奖 ONLY when the user is still on 开奖中 AND this was the last
            // in-flight draw (don't yank focus while sibling draws are pending). The all/其它 tab
            // stays put. Mirrors scratchcard's dk effect (CardHub.jsx). hasOtherInFlight excludes
            // `settled` by seq, so it's correct whether or not watchedRef reflects the forget yet.
            if (filterRef.current === 'drawing' && !hasOtherInFlight(watchedRef.current, settled)) {
                setFilter('drawn')
            }
        })()
        // fire only when the drawn set changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [drawnKey])

    const enriched = useMemo(() => tickets.map((tk) => {
        const key = String(tk.tokenId)
        const watchEntry = watchByToken.get(key) ?? null
        const debt = debtByToken[key] ?? 0n
        const { coarse, needsAction } = deriveTicketStatus(tk, watchEntry, debt)
        return { tk, key, watchEntry, debt, coarse, needsAction, src: srcByToken[key] ?? null }
    }), [tickets, watchByToken, debtByToken, srcByToken])

    const tabCounts = useMemo(() => countByCoarse(enriched), [enriched])

    // Show the entropy-fee hint only when a fee-incurring action is available: a pending
    // ticket (requestDraw) or a recoverable in-flight draw (retry). Reveal/claimDebt cost no
    // entropy fee, and a drawing ticket only carries needsAction when it's recoverable.
    const showFeeHint = useMemo(
        () => enriched.some((e) => e.coarse === 'pending' || (e.coarse === 'drawing' && e.needsAction)),
        [enriched],
    )

    const filtered = useMemo(() => {
        const list = filter === 'all' ? enriched : enriched.filter((e) => e.coarse === filter)
        // Surface actionable tickets (待开奖 / recoverable / has-debt) first; Array.sort is stable so
        // same-priority tickets keep their enumeration order.
        return [...list].sort((a, b) => Number(b.needsAction) - Number(a.needsAction))
    }, [enriched, filter])

    const onRequestDraw = async (tokenId) => {
        setBusy(true)
        try {
            // Omit fee/feeBudget → requestDraw reads a FRESH entropy quote at submit (design D6).
            // The polled `fee.fee` (display only) can be minutes stale on this always-open page.
            const [tx, status, meta] = await lotto.requestDraw(tokenId)
            if (tx && status === 'success') {
                await persistPendingFromReceipt({
                    config, txHash: tx, abi: GreatLottoABI, eventName: 'LottoDrawRequested',
                    addPending: watcher.addPending, kind: 'requestDraw',
                    userRandomNumber: meta?.userRandomNumber, entropyProvider,
                    paidFeeWei: meta?.value, fallbackTokenId: tokenId,
                    coin: { decimals: GLC_DECIMALS, name: 'GLC' },
                }).catch(() => {})
                toast('success', t('drawSuccess'))
                await refresh()
                // Auto-switch 待开奖 → 开奖中 only when the user is STILL on the pending tab —
                // read the live filter via ref (not a value captured before the ~2s tx) so we
                // don't yank focus if they navigated away mid-draw. all/其它 tab stays put; this
                // ticket is now 开奖中 in the 全量 view. Symmetric with the drawnKey rule-c switch.
                if (filterRef.current === 'pending') setFilter('drawing')
            }
        } catch (e) {
            toast('error', e?.shortMessage || e?.message || t('drawFailed'))
        } finally { setBusy(false) }
    }

    const onReveal = async (entry) => {
        setBusy(true)
        try {
            const [tx, status] = await actions.reveal(entry)
            if (tx && status === 'success') { watcher.forget(entry.seq); toast('success', t('revealSuccess')); await refresh() }
        } catch (e) {
            toast('error', e?.shortMessage || e?.message || t('revealFailed'))
        } finally { setBusy(false) }
    }

    const onRetry = async (entry) => {
        setBusy(true)
        try {
            const [tx, status, meta] = await actions.retry(entry.seq)
            if (tx && status === 'success') {
                let newSeq
                try {
                    const receipt = await getTransactionReceipt(config, { hash: tx })
                    for (const log of receipt.logs) {
                        try {
                            const dec = decodeEventLog({ abi: GreatLottoABI, data: log.data, topics: log.topics, eventName: 'RequestRetried', strict: false })
                            if (dec?.eventName === 'RequestRetried' && dec.args?.newSequenceNumber != null) { newSeq = dec.args.newSequenceNumber.toString(); break }
                        } catch { /* not this event */ }
                    }
                } catch { /* best-effort */ }
                // Only drop the old entry once we have the new seq to watch in its place — else a
                // decode miss would leave the in-flight retried request completely unwatched.
                if (newSeq) {
                    watcher.forget(entry.seq)
                    watcher.addPending({ ...entry, seq: newSeq, requestedAt: Math.floor(Date.now() / 1000), userRandomNumber: meta?.newUserRandomNumber ?? entry.userRandomNumber, entropyProvider: entry.entropyProvider ?? entropyProvider, kind: 'retry' })
                }
                toast('success', t('retrySuccess'))
                await refresh()
            }
        } catch (e) {
            toast('error', e?.shortMessage || e?.message || t('retryFailed'))
        } finally { setBusy(false) }
    }

    const onClaimDebt = async (tokenId) => {
        setBusy(true)
        try {
            const [tx, status] = await lotto.claimDebt(tokenId)
            if (tx && status === 'success') { toast('success', t('claimDebtSuccess')); await refresh() }
        } catch (e) {
            toast('error', e?.shortMessage || e?.message || t('claimDebtFailed'))
        } finally { setBusy(false) }
    }

    const onClaimPayout = async () => {
        setBusy(true)
        try {
            const [tx, status] = await pool.claimPayout()
            if (tx && status === 'success') { toast('success', t('claimPayoutSuccess')); await refresh() }
        } catch (e) {
            toast('error', e?.shortMessage || e?.message || t('claimPayoutFailed'))
        } finally { setBusy(false) }
    }

    if (!isConnected) return <Card title={t('title')}><div className="py-8 text-center text-fg-muted text-sm">{t('connectWallet')}</div></Card>
    if (!GreatLottoContractAddress) return <Card title={t('title')}><div className="py-8 text-center text-fg-muted text-sm">{t('notConfigured')}</div></Card>

    const feeStr = fee.fee != null ? formatUnits(fee.fee, GLC_DECIMALS) : null

    return (
        <Card title={t('title')} reload={refresh}>
            <AssetAddress label={t('nftLabel')} address={GreatNftContractAddress} />

            {pendingPayout > 0n && (
                <div className="mb-4 rounded-md border border-warning/40 bg-warning/5 p-3 flex items-center justify-between gap-3 flex-wrap">
                    <span className="text-sm text-warning">
                        {t('pendingPayout')} <span data-testid="pending-payout-amount" className="font-mono">{formatUnits(pendingPayout, GLC_DECIMALS)} GLC</span>
                    </span>
                    <WriteBtn dataTestId="action-claim-payout" action={onClaimPayout} isLoading={busy} variant="primary" size="sm">{t('claimPayout')}</WriteBtn>
                </div>
            )}

            {showFeeHint && (
                <EntropyFeeHint
                    fee={fee.fee}
                    withBuffer={fee.withBuffer}
                    loading={fee.loading}
                    error={fee.error}
                    onRefresh={fee.refresh}
                    className="mb-4"
                />
            )}

            <div className="mb-3 flex items-center gap-2 flex-wrap">
                <div className="inline-flex items-center gap-1" role="tablist">
                    {FILTERS.map((v) => (
                        <button
                            key={v}
                            type="button"
                            role="tab"
                            data-testid={`ticket-filter-${v}`}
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
                            {t(`filter${v.charAt(0).toUpperCase()}${v.slice(1)}`)}{' '}
                            <span className="font-mono text-fg-muted">({tabCounts[v]})</span>
                        </button>
                    ))}
                </div>
                <ViewToggle
                    current={view}
                    onChange={setView}
                    gridTitle={t('viewGrid')}
                    listTitle={t('viewList')}
                    className="ml-auto"
                />
            </div>

            {loading && tickets.length === 0 && (
                <div className="py-8 text-center text-fg-muted text-sm"><Loader2 className="inline animate-spin mr-2" size={16} />{t('loading')}</div>
            )}
            {!loading && filtered.length === 0 && (
                <div className="py-12 text-center">
                    <TicketIcon className="mx-auto mb-3 text-fg-muted" size={28} />
                    <p className="text-sm text-fg-secondary">{t('empty')}</p>
                </div>
            )}

            {filtered.length > 0 && (
                <CollectionView
                    items={filtered}
                    view={view}
                    pageSize={20}
                    resetKey={filter}
                    gridClassName={DEFAULT_GRID}
                    keyOf={(it) => it.key}
                    renderGridItem={({ tk, watchEntry, debt, src }) => (
                        <TicketCard
                            ticket={tk}
                            src={src}
                            watchEntry={watchEntry}
                            debt={debt}
                            feeStr={feeStr}
                            busy={busy}
                            onRequestDraw={onRequestDraw}
                            onReveal={onReveal}
                            onRetry={onRetry}
                            onClaimDebt={onClaimDebt}
                        />
                    )}
                    renderList={(rows) => (
                        <TicketTable
                            items={rows}
                            feeStr={feeStr}
                            busy={busy}
                            onRequestDraw={onRequestDraw}
                            onReveal={onReveal}
                            onRetry={onRetry}
                            onClaimDebt={onClaimDebt}
                        />
                    )}
                />
            )}
        </Card>
    )
}
