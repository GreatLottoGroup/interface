'use client';

import { Suspense, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAccount, useConfig } from 'wagmi';
import { useTranslations } from 'next-intl';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, AlertTriangle, ShoppingCart, Sparkles, Minus, Plus } from 'lucide-react';

import Card from '@/launch/components/card';
import Metric, { MetricList } from '@/launch/components/metric';
import WriteBtn from '@/launch/components/writeBtn';
import { checkboxBase } from '@/launch/components/inputStyles';
import { cn } from '@/lib/cn';

import useAddress from '@/launch/hooks/address';
import useScratchCard from '@/launch/hooks/contracts/ScratchCard';
import useScratchCardNFT from '@/launch/hooks/contracts/ScratchCardNFT';
import { useChannelAttribution } from '@/launch/hooks/channelAttribution';
import ChannelTag from '@/launch/components/channelTag';
import { formatAmount, MaxDrawQuantity, MaxBuyQuantity, getTxUrl, getAddressUrl, ScratchCardPayCoins } from '@/launch/hooks/globalVars';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';

import { getTransactionReceipt } from 'wagmi/actions';
import { decodeEventLog } from 'viem';

import useDrawActions from '@/launch/hooks/useDrawActions';
import { persistPendingFromReceipt } from '@/launch/lib/drawReceipt';

import ScratchCardABI from '@/abi/ScratchCard.json';
import ScratchCardNFTABI from '@/abi/ScratchCardNFT.json';

import CardSvgImage from '@/launch/scratchcard/components/CardSvgImage';
import CardStatusBadge, { getCardStatus } from '@/launch/scratchcard/components/CardStatusBadge';
import ProbabilityTable from '@/launch/scratchcard/components/ProbabilityTable';
import EntropyFeeHint from '@/launch/scratchcard/components/EntropyFeeHint';
import PendingDrawList from '@/launch/scratchcard/components/PendingDrawList';

import useDrawWatcher from '@/launch/scratchcard/hooks/useDrawWatcher';
import useEntropyFee from '@/launch/scratchcard/hooks/useEntropyFee';

import { usePayCoin, PayCoin } from '@/launch/components/payCoin';

const STABLE_DECIMALS = 6;

export default function ScratchCardDetailPage() {
    return (
        <Suspense fallback={<SuspenseFallback />}>
            <ScratchCardDetail />
        </Suspense>
    );
}

function SuspenseFallback() {
    const t = useTranslations('ScratchCard.card');
    return <div className="py-12 text-center text-fg-muted text-sm">{t('loading')}</div>;
}

function ScratchCardDetail() {
    const t = useTranslations('ScratchCard');
    const router = useRouter();
    const searchParams = useSearchParams();
    const tokenIdStr = searchParams?.get('tokenId');
    const tokenId = useMemo(() => {
        try { return tokenIdStr != null && tokenIdStr !== '' ? BigInt(tokenIdStr) : null; } catch { return null; }
    }, [tokenIdStr]);

    // Channel attribution comes from the shared, on-chain-validated provider (survives
    // client-side navigation via localStorage). channelId is a BigInt (0n = no channel);
    // only a validated channel is ever exposed, so it's safe to thread into the buy params.
    const { channelId, channelData } = useChannelAttribution();

    const config = useConfig();
    const chainId = config.state.chainId;
    const { address: accountAddress, isConnected } = useAccount();
    const {
        ScratchCardContractAddress, ScratchCardPrizePoolContractAddress,
        entropyAddress, entropyProvider, getTokenName, getTokenDecimals, CoinList, getScratchCardApproveSpender,
    } = useAddress();
    const setGlobalToast = useContext(SetGlobalToastContext);

    const sc = useScratchCard();
    const nft = useScratchCardNFT();
    const fee = useEntropyFee({ enabled: !!ScratchCardContractAddress });
    const watcher = useDrawWatcher({ enabled: !!ScratchCardContractAddress });
    const actions = useDrawActions({
        contractAddress: ScratchCardContractAddress,
        abi: [...ScratchCardABI, ...ScratchCardNFTABI],
        entropyAddress, entropyProvider,
        payoutAddress: ScratchCardPrizePoolContractAddress,
        feeFn: 'getEntropyFee',
    });
    const [recoverBusy, setRecoverBusy] = useState(false);

    const [overview, setOverview] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [actionLoading, setActionLoading] = useState(false);
    const [heldBalance, setHeldBalance] = useState(0n);

    // Buy form state
    const [quantity, setQuantity] = useState(1);
    const [payCoin, setPayCoin] = useState({});
    // Draw-immediately toggle (mirrors lottery buy-ticket): checked → buyAndDraw, unchecked → buy only.
    // Default checked, keeping the historical "Buy & Draw as primary action" emphasis.
    const [drawImmediately, setDrawImmediately] = useState(true);

    const refresh = useCallback(async () => {
        if (tokenId == null || !ScratchCardContractAddress) return;
        setLoading(true);
        setError(null);
        try {
            const ov = await sc.getCardOverview(tokenId);
            setOverview(ov);
            if (accountAddress) {
                try {
                    const bal = await nft.balanceOf(accountAddress, tokenId);
                    setHeldBalance(BigInt(bal ?? 0));
                } catch { /* ignore */ }
            } else {
                setHeldBalance(0n);
            }
        } catch (e) {
            console.error(e);
            setError(e?.shortMessage || e?.message || t('card.failedToLoad'));
            setOverview(null);
        } finally {
            setLoading(false);
        }
    }, [tokenId, ScratchCardContractAddress, accountAddress, sc, nft, t]);

    useEffect(() => { refresh(); /* eslint-disable-next-line */ }, [tokenId, ScratchCardContractAddress, accountAddress]);

    const card = overview?.card;
    const status = card ? getCardStatus(card) : 'unknown';
    // The buyer picks the pay coin (BuyParam.payToken is buyer-supplied; the Card struct does
    // NOT carry a payToken — the issue-time token only funds the prize pool). So coin/decimals
    // come from the selected payCoin, not the card.
    const coinName = payCoin?.name || '';
    const decimals = payCoin?.decimals ?? STABLE_DECIMALS;
    // wei formatter — for on-chain wei amounts (allowance / balance / prizePool).
    const fmt = useCallback((units) => {
        if (units == null) return '—';
        try { return formatAmount(BigInt(units), decimals); } catch { return units.toString(); }
    }, [decimals]);
    // whole-token formatter — card.price / awards / totalCost are stored as WHOLE TOKENS
    // on-chain (the contract scales by 10**decimals internally), so scale up before formatting.
    const fmtWhole = useCallback((whole) => {
        if (whole == null) return '—';
        try { return formatAmount(BigInt(whole) * (10n ** BigInt(decimals)), decimals); } catch { return String(whole); }
    }, [decimals]);

    const { payExecute, isLoading: coinIsLoading, isPending: coinIsPending } = usePayCoin(payCoin, setPayCoin, { getSpender: getScratchCardApproveSpender });

    // Buyer-facing pay-coin picker (same allowed set as issue). Coin select + balance/allowance
    // display + permit toggle + increase-allowance button are all in the shared <PayCoin> below;
    // `autoSelectFirst` defaults to the first allowed coin once connected.
    const buyCoinList = useMemo(
        () => Object.keys(CoinList).filter((name) => ScratchCardPayCoins.includes(name)),
        [CoinList],
    );

    // ---- derived numbers ----
    const remaining   = overview?.remainingCards ?? 0n;
    const pending     = overview?.pendingCount ?? 0n;
    const sold        = card?.totalSupply ?? 0n;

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
        for (const row of card.awards ?? []) sum += BigInt(Array.isArray(row) ? row[1] : row.count ?? 0);
        return card.quantity > sum ? card.quantity - sum : 0n;
    }, [card]);

    const liveRtp = useMemo(() => {
        if (!card || remaining === 0n) return null;
        let sumExpected = 0n;
        const ar = overview?.awardRemaining ?? [];
        (card.awards ?? []).forEach((row, i) => {
            const prize = BigInt(Array.isArray(row) ? row[0] : row.prize ?? 0);
            const rem = BigInt(ar[i] ?? 0);
            sumExpected += prize * rem;
        });
        const denom = card.price * remaining;
        if (denom === 0n) return null;
        return Number(sumExpected) / Number(denom);
    }, [card, overview, remaining]);

    // ---- pending draws list scoped to THIS card ----
    const pendingForThisCard = useMemo(() => {
        if (tokenId == null) return [];
        return watcher.watched.filter((e) => e.tokenId === tokenId.toString());
    }, [watcher.watched, tokenId]);

    // ---- form validation ----
    // totalCost is in WHOLE tokens (card.price is whole-token). totalCostWei is the actual
    // amount pulled on-chain (contract scales via getAmount) — used for balance/allowance checks.
    const totalCost = useMemo(() => {
        if (!card) return 0n;
        return card.price * BigInt(Math.max(1, quantity));
    }, [card, quantity]);
    const totalCostWei = useMemo(() => totalCost * (10n ** BigInt(decimals)), [totalCost, decimals]);

    // Two flavors: `disabledHard` (real blocker → red/yellow) vs `loadingSoft`
    // (transient → muted gray). Mixing them in the same yellow box made first
    // paint look like an error state.
    const buyDisabledHard = (() => {
        if (!isConnected) return t('card.buyDisabledConnect');
        if (!card) return null;
        if (status !== 'active') return t('card.buyDisabledNotActive');
        if (remaining < BigInt(quantity)) return t('card.buyDisabledLowRemaining', { n: remaining.toString() });
        return null;
    })();
    const buyLoadingSoft = (!buyDisabledHard && card && (!payCoin?.name || !payCoin?.address))
        ? t('card.loadingPayToken')
        : null;
    const buyDisabledReason = buyDisabledHard || buyLoadingSoft;

    // Buy-and-draw caps quantity at MaxDrawQuantity (10); a plain buy allows up to MaxBuyQuantity (100).
    const qtyMax = drawImmediately ? MaxDrawQuantity : MaxBuyQuantity;
    const onToggleDraw = (checked) => {
        setDrawImmediately(checked);
        // Switching into draw mode with a too-large quantity: clamp to the draw cap.
        if (checked && quantity > MaxDrawQuantity) setQuantity(MaxDrawQuantity);
    };

    // ---- buy / buyAndDraw / draw existing ----
    // `card.price` and `totalCost` are already in token units (decimals applied
    // at issue time), so payExecute is invoked with `asUnits: true`.
    const coinSnapshot = useMemo(() => ({
        payToken: payCoin?.address ?? null,
        decimals,
        name: coinName,
    }), [payCoin?.address, decimals, coinName]);

    const onBuy = async () => {
        if (buyDisabledReason) {
            setGlobalToast({ status: 'error', subTitle: t('card.buyToastSubTitle'), message: buyDisabledReason });
            return;
        }
        // 单独购买上限校验放在点击时（输入框硬上限也是 MaxBuyQuantity，此处为兜底）
        if (quantity > MaxBuyQuantity) {
            setGlobalToast({ status: 'error', subTitle: t('card.buyToastSubTitle'), message: t('card.qtyExceedsBuyMax', { n: MaxBuyQuantity }) });
            return;
        }
        setActionLoading(true);
        try {
            const buyParam = {
                tokenId,
                quantity: BigInt(quantity),
                payToken: payCoin.address,
                channelId,
                deadline: 0n,
            };
            const tx = await payExecute(
                () => sc.buyScratchCard(buyParam),
                () => sc.buyScratchCardWithSign(buyParam, totalCostWei),
                totalCostWei,
                { asUnits: true },
            );
            if (tx) {
                setGlobalToast({ status: 'success', subTitle: t('card.buyToastSubTitle'), message: t('card.buySuccess') });
                // Bought cards now sit in the wallet — jump to my-cards to see them.
                router.push('/launch/scratchcard/my-cards');
            }
        } catch (e) {
            console.error(e);
            setGlobalToast({ status: 'error', subTitle: t('card.buyToastSubTitle'), message: e?.shortMessage || e?.message || t('card.claimGenericFailure') });
        } finally {
            setActionLoading(false);
        }
    };

    const onBuyAndDraw = async () => {
        if (buyDisabledReason) {
            setGlobalToast({ status: 'error', subTitle: t('card.buyAndDrawToastSubTitle'), message: buyDisabledReason });
            return;
        }
        if (quantity > MaxDrawQuantity) {
            // 购买并开奖上限 10：报错并把输入框自动改回上限值
            setQuantity(MaxDrawQuantity);
            setGlobalToast({ status: 'error', subTitle: t('card.buyAndDrawToastSubTitle'), message: t('card.qtyExceedsMax', { n: MaxDrawQuantity }) });
            return;
        }
        if (fee.fee == null) {
            setGlobalToast({ status: 'error', subTitle: t('card.buyAndDrawToastSubTitle'), message: t('card.feeNotLoaded') });
            return;
        }
        setActionLoading(true);
        try {
            const buyParam = {
                tokenId,
                quantity: BigInt(quantity),
                payToken: payCoin.address,
                channelId,
                deadline: 0n,
            };
            // Omit fee/feeBudget → the tx reads a FRESH entropy quote at submit (design D6);
            // `fee.fee` here is a display-only mount read (no background polling).
            const result = await payExecute(
                () => sc.buyAndDraw(buyParam),
                () => sc.buyAndDrawWithSign(buyParam, totalCostWei),
                totalCostWei,
                { asUnits: true },
            );
            const tx = Array.isArray(result) ? result[0] : result;
            const status = Array.isArray(result) ? result[1] : null;
            const meta = Array.isArray(result) ? result[2] : null;
            if (tx && status === 'success') {
                await persistPendingFromReceipt({
                    config, txHash: tx,
                    abi: ScratchCardABI, eventName: 'ScratchCardDrawRequested',
                    addPending: watcher.addPending, kind: 'buyAndDraw',
                    userRandomNumber: meta?.userRandomNumber, entropyProvider,
                    paidFeeWei: meta?.value,
                    fallbackTokenId: tokenId, fallbackQuantity: quantity,
                    coin: coinSnapshot,
                });
                setGlobalToast({ status: 'success', subTitle: t('card.buyAndDrawToastSubTitle'), message: t('card.drawRequested') });
                // Merged buy / buy&draw button — both paths land on my-cards. The in-flight draw
                // is already persisted via watcher.addPending above, and my-cards renders its own
                // PendingDrawList from the shared watcher, so draw progress stays visible there.
                router.push('/launch/scratchcard/my-cards');
            }
        } catch (e) {
            console.error(e);
            setGlobalToast({ status: 'error', subTitle: t('card.buyAndDrawToastSubTitle'), message: e?.shortMessage || e?.message || t('card.claimGenericFailure') });
        } finally {
            setActionLoading(false);
        }
    };

    const onDrawExisting = async () => {
        if (!isConnected) return;
        if (heldBalance === 0n) return;
        const drawQty = Number(heldBalance > BigInt(MaxDrawQuantity) ? BigInt(MaxDrawQuantity) : heldBalance);
        if (fee.fee == null) {
            setGlobalToast({ status: 'error', subTitle: t('card.drawToastSubTitle'), message: t('card.feeNotLoaded') });
            return;
        }
        setActionLoading(true);
        try {
            // Omit fee/feeBudget → fresh entropy quote read at submit (design D6).
            const result = await sc.draw(tokenId, BigInt(drawQty));
            const tx = Array.isArray(result) ? result[0] : result;
            const status = Array.isArray(result) ? result[1] : null;
            const meta = Array.isArray(result) ? result[2] : null;
            if (tx && status === 'success') {
                await persistPendingFromReceipt({
                    config, txHash: tx,
                    abi: ScratchCardABI, eventName: 'ScratchCardDrawRequested',
                    addPending: watcher.addPending, kind: 'draw',
                    userRandomNumber: meta?.userRandomNumber, entropyProvider,
                    paidFeeWei: meta?.value,
                    fallbackTokenId: tokenId, fallbackQuantity: drawQty,
                    coin: coinSnapshot,
                });
                setGlobalToast({ status: 'success', subTitle: t('card.drawToastSubTitle'), message: t('card.drawRequested') });
                await refresh();
            }
        } catch (e) {
            console.error(e);
            setGlobalToast({ status: 'error', subTitle: t('card.drawToastSubTitle'), message: e?.shortMessage || e?.message || t('card.claimGenericFailure') });
        } finally {
            setActionLoading(false);
        }
    };

    // ---- recovery handlers passed to PendingDrawList ----
    // Manual reveal (gas only) must be attempted before re-draw; only forget the
    // local entry once a tx CONFIRMS successfully.
    const onReveal = async (entry) => {
        setRecoverBusy(true);
        try {
            const [tx, status] = await actions.reveal(entry);
            if (tx && status === 'success') {
                setGlobalToast({ status: 'success', subTitle: t('card.drawToastSubTitle'), message: t('card.drawRequested') });
                watcher.forget(entry.seq);
                await refresh();
            }
        } catch (e) {
            setGlobalToast({ status: 'error', subTitle: t('card.drawToastSubTitle'), message: e?.shortMessage || e?.message || t('card.claimGenericFailure') });
        } finally {
            setRecoverBusy(false);
        }
    };
    const onRetry = async (entry) => {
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
                            if (dec?.eventName === 'RequestRetried' && dec.args?.newSequenceNumber != null) {
                                newSeq = dec.args.newSequenceNumber.toString();
                                break;
                            }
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
                setGlobalToast({ status: 'success', subTitle: t('card.drawToastSubTitle'), message: t('card.drawRequested') });
                await refresh();
            }
        } catch (e) {
            setGlobalToast({ status: 'error', subTitle: t('card.drawToastSubTitle'), message: e?.shortMessage || e?.message || t('card.claimGenericFailure') });
        } finally {
            setRecoverBusy(false);
        }
    };

    const isBusy = actionLoading || sc.isLoading || sc.isPending || coinIsLoading || coinIsPending;
    const txExplorer = (hash) => getTxUrl(chainId, hash);

    // ---- render guards ----
    if (!ScratchCardContractAddress) return <FallbackCard title={t('card.pageTitleFallback')} message={t('card.contractNotConfigured')} />;
    if (tokenId == null) return <FallbackCard title={t('card.pageTitleFallback')} message={t('card.invalidId')} />;
    if (loading && !card) return <FallbackCard title={t('card.pageTitleFallback')} message={t('card.loading')} muted />;
    if (error || !card) {
        return (
            <div className="py-2">
                <Card title={t('card.pageTitleFallback')}>
                    <div className="py-8 text-center">
                        <AlertTriangle className="mx-auto mb-3 text-warning" size={28} />
                        <p className="text-sm text-fg-secondary">{error || t('card.cardNotFound')}</p>
                        <Link href="/launch/scratchcard/buy-card" className="text-xs text-accent-cyan hover:underline mt-2 inline-block">
                            {t('card.backToExplore')}
                        </Link>
                    </div>
                </Card>
            </div>
        );
    }

    return (
        <div className="py-2 space-y-5">
            <div className="flex items-center justify-between gap-3 flex-wrap">
                <Link href="/launch/scratchcard/buy-card" className="inline-flex items-center gap-1.5 text-xs text-fg-muted hover:text-fg transition-colors">
                    <ArrowLeft size={14} /> {t('card.browseAllCards')}
                </Link>
                <CardStatusBadge status={status} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <Card title={card.name || t('explore.cardFallback', { tokenId })} subTitle={`#${tokenId.toString()}`}>
                    <CardSvgImage tokenId={card.tokenId ?? tokenId} />
                    {card.description && (
                        <p className="text-sm text-fg-secondary mt-3">{card.description}</p>
                    )}
                </Card>

                <Card title={t('card.buyTitle')} reload={refresh}>
                    {channelId > 0n && channelData && (
                        <div className="mb-3 flex justify-end">
                            <ChannelTag channelId={channelId} channelData={channelData} />
                        </div>
                    )}
                    {status !== 'active' && (
                        <div className="mb-3 px-3 py-2 rounded text-xs text-warning bg-warning/10 border border-warning/30">
                            {t('card.notForSale', { status: t(`common.${status}`) })}
                        </div>
                    )}
                    {heldBalance > 0n && (
                        <div className="mb-3 px-3 py-2 rounded text-xs text-accent-cyan bg-accent-cyan/10 border border-accent-cyan/30 flex items-center justify-between gap-3 flex-wrap">
                            <span>
                                {t.rich('card.youHold', {
                                    n: Number(heldBalance),
                                    b: (chunks) => <span className="font-mono">{chunks}</span>,
                                })}
                            </span>
                            <Link href="/launch/scratchcard/my-cards" className="underline hover:text-fg whitespace-nowrap">{t('card.openInMine')}</Link>
                        </div>
                    )}

                    <div className="mb-3">
                        <PayCoin
                            payCoin={payCoin}
                            setPayCoin={setPayCoin}
                            getSpender={getScratchCardApproveSpender}
                            options={buyCoinList}
                            autoSelectFirst
                            showPermit
                        />
                    </div>

                    <div className="flex items-center gap-3 mb-3">
                        <span className="text-xs uppercase tracking-wider text-fg-muted w-20 shrink-0">{t('card.quantity')}</span>
                        <QuantityStepper value={quantity} onChange={setQuantity} max={qtyMax} />
                        <span className="text-xs text-fg-muted">{t('card.buyQtyHint', { buy: MaxBuyQuantity, draw: MaxDrawQuantity })}</span>
                    </div>

                    <MetricList className="mb-4">
                        <Metric label={t('card.metricPayToken')}><span className="font-mono">{coinName || '—'}</span></Metric>
                        <Metric label={t('card.metricUnitPrice')}><span className="font-mono">{fmtWhole(card.price)} {coinName}</span></Metric>
                        <Metric label={t('card.metricTotal')}><span className="font-mono">{fmtWhole(totalCost)} {coinName}</span></Metric>
                    </MetricList>

                    <label className="mb-4 flex items-center gap-2.5 cursor-pointer select-none rounded-md border border-border-subtle bg-white/[0.02] p-3">
                        <input
                            type="checkbox"
                            checked={drawImmediately}
                            onChange={(e) => onToggleDraw(e.target.checked)}
                            className={checkboxBase}
                        />
                        <Sparkles size={14} className="text-accent-cyan" />
                        <span className="text-sm text-fg">{t('card.drawImmediately')}</span>
                        <span className="text-xs text-fg-muted">{t('card.drawImmediatelyHint')}</span>
                    </label>

                    {drawImmediately && (
                        <EntropyFeeHint
                            fee={fee.fee}
                            withBuffer={fee.withBuffer}
                            loading={fee.loading}
                            error={fee.error}
                            onRefresh={fee.refresh}
                            className="mb-4"
                        />
                    )}

                    {buyDisabledHard && (
                        <div className="mb-3 text-xs text-warning bg-warning/10 border border-warning/30 rounded px-3 py-2">
                            {buyDisabledHard}
                        </div>
                    )}
                    {!buyDisabledHard && buyLoadingSoft && (
                        <div className="mb-3 text-xs text-fg-muted bg-bg-overlay/40 border border-border-subtle rounded px-3 py-2">
                            {buyLoadingSoft}
                        </div>
                    )}

                    <div className="flex flex-col gap-2">
                        <WriteBtn
                            action={drawImmediately ? onBuyAndDraw : onBuy}
                            isLoading={isBusy}
                            disabled={!!buyDisabledReason}
                            variant="primary"
                            size="lg"
                            className={cn('justify-center', buyDisabledReason && 'opacity-50 cursor-not-allowed')}
                        >
                            {drawImmediately ? (
                                <><Sparkles size={16} /> {t('card.buyAndDrawCta')} {quantity > 1 ? `× ${quantity}` : ''}</>
                            ) : (
                                <><ShoppingCart size={16} /> {t('card.buyOnlyCta')}</>
                            )}
                        </WriteBtn>
                        {heldBalance > 0n && (
                            <WriteBtn
                                action={onDrawExisting}
                                isLoading={isBusy}
                                variant="secondary"
                                size="md"
                                className="justify-center"
                            >
                                <Sparkles size={14} /> {t('card.drawHeldCta', { n: Number(heldBalance > BigInt(MaxDrawQuantity) ? BigInt(MaxDrawQuantity) : heldBalance) })}
                            </WriteBtn>
                        )}
                    </div>
                </Card>
            </div>

            <Card title={t('card.statsTitle')}>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4">
                    <Metric label={t('card.statusLabel')}><CardStatusBadge status={status} /></Metric>
                    <Metric label={t('card.creator')}>
                        <a
                            href={getAddressUrl(chainId, card.creator)}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="font-mono text-xs hover:underline"
                        >
                            {shortAddr(card.creator)}
                        </a>
                    </Metric>
                    <Metric label={t('card.created')}><span className="font-mono text-xs">{formatDate(card.createdAt)}</span></Metric>
                    <Metric label={t('card.totalQuantity')}><span className="font-mono">{card.quantity.toString()}</span></Metric>
                    <Metric label={t('card.sold')}><span className="font-mono">{sold.toString()}</span></Metric>
                    <Metric label={t('card.remaining')}><span className="font-mono">{remaining.toString()}</span></Metric>
                    <Metric label={t('card.pendingDraws')}>
                        <span className={cn('font-mono', pending > 0n && 'text-warning')}>{pending.toString()}</span>
                    </Metric>
                    <Metric label={t('card.prizePool')}><span className="font-mono">{fmt(overview.prizePool)} {coinName}</span></Metric>
                    {liveRtp != null && (
                        <Metric label={t('card.liveRtp')}>
                            <span className="font-mono">{(liveRtp * 100).toFixed(2)}%</span>
                        </Metric>
                    )}
                </div>
            </Card>

            <Card title={t('card.awardsTitle')}>
                <ProbabilityTable
                    tiers={tiers}
                    emptyCount={emptyCount}
                    cardsRemaining={remaining}
                    awardRemaining={overview.awardRemaining}
                    formatAmount={fmtWhole}
                />
                <div className="text-[0.7rem] text-fg-muted mt-3 leading-relaxed">
                    {t.rich('card.probabilityNote', {
                        b: (chunks) => <strong>{chunks}</strong>,
                        em: (chunks) => <em>{chunks}</em>,
                        code: (chunks) => <code>{chunks}</code>,
                    })}
                </div>
            </Card>

            {pendingForThisCard.length > 0 && (
                <Card title={t('card.yourInflightDraws')}>
                    <PendingDrawList
                        entries={pendingForThisCard}
                        onReveal={onReveal}
                        onRetry={onRetry}
                        onForget={watcher.forget}
                        busy={isBusy || recoverBusy}
                        txExplorer={txExplorer}
                        formatBonus={fmtWhole}
                    />
                </Card>
            )}
        </div>
    );
}

function QuantityStepper({ value, onChange, max = 10 }) {
    return (
        <div className="inline-flex items-stretch border border-border-subtle rounded overflow-hidden">
            <button
                type="button"
                onClick={() => onChange(Math.max(1, value - 1))}
                disabled={value <= 1}
                className="px-2 py-1 hover:bg-bg-overlay/60 disabled:opacity-40"
            >
                <Minus size={12} />
            </button>
            <input
                type="number"
                value={value}
                onChange={(e) => {
                    const n = parseInt(e.target.value, 10);
                    if (Number.isNaN(n)) return;
                    onChange(Math.max(1, Math.min(max, n)));
                }}
                className="w-12 text-center bg-bg-overlay/40 text-sm font-mono"
            />
            <button
                type="button"
                onClick={() => onChange(Math.min(max, value + 1))}
                disabled={value >= max}
                className="px-2 py-1 hover:bg-bg-overlay/60 disabled:opacity-40"
            >
                <Plus size={12} />
            </button>
        </div>
    );
}

function FallbackCard({ title, message, muted }) {
    return (
        <div className="py-2">
            <Card title={title}>
                <div className={cn('py-8 text-center', muted ? 'text-fg-muted text-sm' : 'text-fg-secondary')}>
                    {message}
                </div>
            </Card>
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
    } catch { return '—'; }
}

