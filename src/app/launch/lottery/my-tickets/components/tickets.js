'use client';

import { useState, useEffect, useCallback } from 'react'
import { useTranslations } from 'next-intl'
import { useAccount, useChainId, useConfig } from 'wagmi'
import { getTransactionReceipt } from 'wagmi/actions'
import { decodeEventLog, formatUnits } from 'viem'
import { Ticket as TicketIcon, Loader2, Sparkles, RotateCw, ExternalLink } from 'lucide-react'

import useAddress from '@/launch/hooks/address'
import useGreatLotto from '@/launch/hooks/contracts/GreatLotto'
import useGreatLottoNft from '@/launch/hooks/contracts/GreatLottoNft'
import usePrizePool from '@/launch/hooks/contracts/PrizePool'
import useDrawWatcher from '@/launch/hooks/useDrawWatcher'
import useDrawActions from '@/launch/hooks/useDrawActions'
import useEntropyFee from '@/launch/hooks/useEntropyFee'
import { persistPendingFromReceipt } from '@/launch/lib/drawReceipt'
import { getTxUrl } from '@/launch/hooks/globalVars'

import Card from '@/launch/components/card'
import WriteBtn from '@/launch/components/writeBtn'
import DrawStateBadge from '@/launch/components/DrawStateBadge'

import GreatLottoABI from '@/abi/GreatLotto.json'
import PrizePoolABI from '@/abi/PrizePool.json'

const LOTTERY_PREFIX = 'lottery:pending:'
const GLC_DECIMALS = 18

// DrawState enum (IGreatLottoNFT): 0 None, 1 Requested, 2 Drawn
const STATE = { NONE: 0, REQUESTED: 1, DRAWN: 2 }

export default function Tickets() {
    const t = useTranslations('Lottery.myTickets')
    const config = useConfig()
    const chainId = useChainId()
    const { address: account, isConnected } = useAccount()
    const {
        GreatLottoContractAddress, PrizePoolContractAddress,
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
    const [debtByToken, setDebtByToken] = useState({})
    const [loading, setLoading] = useState(false)
    const [busy, setBusy] = useState(false)
    const [pendingPayout, setPendingPayout] = useState(0n)

    const statusFor = (seq) => watcher.watched.find((w) => w.seq === String(seq))

    const refresh = useCallback(async () => {
        if (!isConnected || !GreatLottoContractAddress) return
        setLoading(true)
        try {
            const list = await nft.listAllTicketsByOwner(account)
            const arr = Array.isArray(list) ? list : []
            setTickets(arr)
            // debts for drawn tickets
            const debts = {}
            await Promise.all(arr.filter((t) => Number(t.drawState) === STATE.DRAWN).map(async (t) => {
                try { debts[t.tokenId?.toString?.()] = BigInt((await pool.getDebt(t.tokenId)) ?? 0) } catch { /* ignore */ }
            }))
            setDebtByToken(debts)
            try { setPendingPayout(BigInt((await pool.pendingPayoutOf(account)) ?? 0)) } catch { /* ignore */ }
        } catch (e) {
            console.error('load tickets failed', e)
            setTickets([])
        } finally {
            setLoading(false)
        }
    }, [isConnected, GreatLottoContractAddress, account, nft, pool])

    useEffect(() => { refresh() }, [refresh])

    const txExplorer = (hash) => getTxUrl(chainId, hash)

    const onRequestDraw = async (tokenId) => {
        setBusy(true)
        try {
            const [tx, status, meta] = await lotto.requestDraw(tokenId, { fee: fee.fee, feeBudget: fee.withBuffer })
            if (tx && status === 'success') {
                await persistPendingFromReceipt({
                    config, txHash: tx, abi: GreatLottoABI, eventName: 'LottoDrawRequested',
                    addPending: watcher.addPending, kind: 'requestDraw',
                    userRandomNumber: meta?.userRandomNumber, entropyProvider,
                    paidFeeWei: meta?.value, fallbackTokenId: tokenId,
                    coin: { decimals: GLC_DECIMALS, name: 'GLC' },
                }).catch(() => {})
                await refresh()
            }
        } finally { setBusy(false) }
    }

    const onReveal = async (entry) => {
        setBusy(true)
        try { const [tx, status] = await actions.reveal(entry); if (tx && status === 'success') { watcher.forget(entry.seq); await refresh() } }
        finally { setBusy(false) }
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
                watcher.forget(entry.seq)
                if (newSeq) watcher.addPending({ ...entry, seq: newSeq, requestedAt: Math.floor(Date.now() / 1000), userRandomNumber: meta?.newUserRandomNumber ?? entry.userRandomNumber, entropyProvider: entry.entropyProvider ?? entropyProvider, kind: 'retry' })
                await refresh()
            }
        } finally { setBusy(false) }
    }

    const onClaimDebt = async (tokenId) => {
        setBusy(true)
        try { const [tx, status] = await lotto.claimDebt(tokenId); if (tx && status === 'success') await refresh() }
        finally { setBusy(false) }
    }

    const onClaimPayout = async () => {
        setBusy(true)
        try { const [tx, status] = await pool.claimPayout(); if (tx && status === 'success') await refresh() }
        finally { setBusy(false) }
    }

    if (!isConnected) return <Card title={t('title')}><div className="py-8 text-center text-fg-muted text-sm">{t('connectWallet')}</div></Card>
    if (!GreatLottoContractAddress) return <Card title={t('title')}><div className="py-8 text-center text-fg-muted text-sm">{t('notConfigured')}</div></Card>

    return (
        <Card title={t('title')} reload={refresh}>
            {pendingPayout > 0n && (
                <div className="mb-4 rounded-md border border-warning/40 bg-warning/5 p-3 flex items-center justify-between gap-3 flex-wrap">
                    <span className="text-sm text-warning">{t('pendingPayout')} <span className="font-mono">{formatUnits(pendingPayout, GLC_DECIMALS)} GLC</span></span>
                    <WriteBtn action={onClaimPayout} isLoading={busy} variant="primary" size="sm">{t('claimPayout')}</WriteBtn>
                </div>
            )}

            {loading && tickets.length === 0 && <div className="py-8 text-center text-fg-muted text-sm"><Loader2 className="inline animate-spin mr-2" size={16} />{t('loading')}</div>}
            {!loading && tickets.length === 0 && (
                <div className="py-12 text-center">
                    <TicketIcon className="mx-auto mb-3 text-fg-muted" size={28} />
                    <p className="text-sm text-fg-secondary">{t('empty')}</p>
                </div>
            )}

            <div className="flex flex-col gap-3">
                {tickets.map((tk) => (
                    <TicketRow
                        key={tk.tokenId?.toString?.() ?? String(tk.tokenId)}
                        ticket={tk}
                        debt={debtByToken[tk.tokenId?.toString?.()] ?? 0n}
                        feeStr={fee.fee != null ? formatUnits(fee.fee, 18) : null}
                        watchEntry={statusFor(tk.sequenceNumber)}
                        busy={busy}
                        onRequestDraw={onRequestDraw}
                        onReveal={onReveal}
                        onRetry={onRetry}
                        onClaimDebt={onClaimDebt}
                        txExplorer={txExplorer}
                    />
                ))}
            </div>
        </Card>
    )
}

function TicketRow({ ticket, debt, feeStr, watchEntry, busy, onRequestDraw, onReveal, onRetry, onClaimDebt, txExplorer }) {
    const t = useTranslations('Lottery.myTickets')
    const [confirming, setConfirming] = useState(false)
    const tokenId = ticket.tokenId
    const drawState = Number(ticket.drawState ?? 0)
    const coarse = drawState === STATE.DRAWN ? 'drawn'
        : drawState === STATE.REQUESTED ? (watchEntry?.status ?? 'requested')
            : 'none'

    return (
        <div className="rounded-md border border-border-subtle bg-white/[0.02] p-3 flex flex-col gap-2">
            <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-sm text-fg">#{tokenId?.toString?.()}</span>
                {coarse !== 'none' && <DrawStateBadge status={coarse} />}
                {drawState === STATE.NONE && <span className="text-[0.7rem] uppercase tracking-wider text-fg-muted">{t('notDrawn')}</span>}
                <span className="text-[0.7rem] text-fg-muted">{t('multiple', { n: Number(ticket.multiple ?? 1) })}</span>
            </div>

            {drawState === STATE.DRAWN && (
                <div className="text-xs text-fg-secondary">
                    {t('numbers')} <span className="font-mono">{Array.from(ticket.drawNumber ?? []).map((n) => Number(n)).join(' ')}</span>
                    {BigInt(ticket.normalAward ?? 0) > 0n && <> · {t('award')} <span className="font-mono text-success">{formatUnits(BigInt(ticket.normalAward), GLC_DECIMALS)} GLC</span></>}
                    {BigInt(ticket.topBonusAmount ?? 0) > 0n && <> · {t('topBonus')} <span className="font-mono text-accent-cyan">{formatUnits(BigInt(ticket.topBonusAmount), GLC_DECIMALS)} GLC</span></>}
                    {debt > 0n && <> · {t('unpaid')} <span className="font-mono text-warning">{formatUnits(debt, GLC_DECIMALS)} GLC</span></>}
                </div>
            )}

            <div className="flex items-center gap-2 flex-wrap">
                {drawState === STATE.NONE && (
                    <WriteBtn action={() => onRequestDraw(tokenId)} isLoading={busy} variant="primary" size="sm">
                        <Sparkles size={13} className="mr-1" /> {feeStr ? t('requestDrawFee', { fee: Number(feeStr).toFixed(5) }) : t('requestDraw')}
                    </WriteBtn>
                )}

                {coarse === 'requested' && (
                    <span className="text-xs text-fg-muted inline-flex items-center gap-1"><Loader2 size={12} className="animate-spin" /> {t('waitingCallback')}</span>
                )}

                {coarse === 'recoverable' && watchEntry && (
                    <>
                        <WriteBtn action={() => onReveal(watchEntry)} isLoading={busy} disabled={busy} variant="primary" size="sm">
                            <Sparkles size={13} className="mr-1" /> {t('manualReveal')}
                        </WriteBtn>
                        {!confirming && (
                            <button type="button" disabled={busy} className="inline-flex items-center gap-1 text-xs text-warning hover:text-warning/80 underline disabled:opacity-50" onClick={() => setConfirming(true)}>
                                <RotateCw size={12} /> {t('redraw')}
                            </button>
                        )}
                        {confirming && (
                            <span className="inline-flex items-center gap-2 text-xs flex-wrap">
                                <span className="text-warning">{t('redrawConfirmHint')}</span>
                                <WriteBtn action={() => { setConfirming(false); onRetry(watchEntry) }} isLoading={busy} disabled={busy} variant="secondary" size="sm">{t('redrawConfirm')}</WriteBtn>
                                <button type="button" className="text-fg-muted underline" onClick={() => setConfirming(false)}>{t('cancel')}</button>
                            </span>
                        )}
                    </>
                )}

                {drawState === STATE.DRAWN && debt > 0n && (
                    <WriteBtn action={() => onClaimDebt(tokenId)} isLoading={busy} variant="primary" size="sm">{t('claimDebt')}</WriteBtn>
                )}

                {watchEntry?.txHash && coarse === 'requested' && txExplorer && (
                    <a href={txExplorer(watchEntry.txHash)} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-xs text-fg-muted hover:text-fg-secondary">
                        {t('requestTx')} <ExternalLink size={11} />
                    </a>
                )}
            </div>
        </div>
    )
}
