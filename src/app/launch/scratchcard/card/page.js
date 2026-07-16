'use client';

import { Suspense, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAccount, useConfig } from 'wagmi';
import { useTranslations } from 'next-intl';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, AlertTriangle, ShoppingCart, Sparkles } from 'lucide-react';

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
import ConnectWalletCta from '@/launch/components/connectWalletCta';
import useMounted from '@/launch/hooks/useMounted';
import usePersistedBool from '@/launch/hooks/usePersistedBool';
import { SCRATCHCARD_DRAW_KEY } from '@/launch/lib/uiPrefs';
import { formatAmount, MaxDrawQuantity, MaxBuyQuantity, getAddressUrl, ScratchCardPayCoins } from '@/launch/hooks/globalVars';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';

import { persistPendingFromReceipt } from '@/launch/lib/drawReceipt';
import { addPending as addPendingLs } from '@/launch/lib/pendingDraws';

import ScratchCardABI from '@/abi/ScratchCard.json';

import CardSvgImage from '@/launch/scratchcard/components/CardSvgImage';
import CardStatusBadge, { getCardStatus } from '@/launch/scratchcard/components/CardStatusBadge';
import ProbabilityTable from '@/launch/scratchcard/components/ProbabilityTable';
import EntropyFeeHint from '@/launch/components/EntropyFeeHint';
import QuantityStepper from '@/launch/scratchcard/components/QuantityStepper';

import { STORAGE_PREFIX } from '@/launch/scratchcard/hooks/useDrawWatcher';
import useEntropyFee from '@/launch/scratchcard/hooks/useEntropyFee';

import { usePayCoin, PayCoin } from '@/launch/components/payCoin';
import { usd } from '@/launch/components/coinShow';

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
    // The render below branches on both the wallet CHAIN (ScratchCardContractAddress from
    // useAddress) and the CONNECTION (buy panel vs connect CTA) — both diverge between the
    // default-chain/disconnected SSR-prerender and the client's persisted chain+connection.
    // The `!mounted` early-return (render guards) holds a chain/connection-independent placeholder
    // on the server AND the client's first paint, so past that gate raw isConnected /
    // ScratchCardContractAddress are safe (their branches never render pre-mount).
    const mounted = useMounted();
    const {
        ScratchCardContractAddress, entropyProvider,
        getTokenName, getTokenDecimals, CoinList, getScratchCardApproveSpender,
    } = useAddress();
    const setGlobalToast = useContext(SetGlobalToastContext);

    const sc = useScratchCard();
    const nft = useScratchCardNFT();
    const fee = useEntropyFee({ enabled: !!ScratchCardContractAddress });

    const [overview, setOverview] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [actionLoading, setActionLoading] = useState(false);
    const [heldBalance, setHeldBalance] = useState(0n);

    // Buy form state
    const [quantity, setQuantity] = useState(1);
    const [payCoin, setPayCoin] = useState({});
    // Draw-immediately toggle (mirrors lottery buy-ticket): checked → buyAndDraw, unchecked → buy only.
    // Default checked, keeping the historical "Buy & Draw as primary action" emphasis. buyAndDraw does
    // NOT add a scratch gesture (design D1) — the scratch ritual lives on my-cards for held cards.
    // Persisted per product (own key, NOT shared with the lottery buy flow — deliberate).
    const [drawImmediately, setDrawImmediately] = usePersistedBool(SCRATCHCARD_DRAW_KEY, true);

    // Persist an in-flight buyAndDraw straight to the shared localStorage bucket (no watcher hook
    // mounted here — the purchase page carries NO draw-progress UI, design §5). my-cards' watcher
    // reads the same bucket on mount. localStorage write is synchronous, so it lands before we
    // router.push to my-cards.
    const persistBuyAndDraw = useCallback(
        (entry) => addPendingLs(STORAGE_PREFIX, chainId, accountAddress, entry),
        [chainId, accountAddress],
    );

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
        // Only rendered inside the connected buy panel (isConnected is guaranteed true there),
        // so there is no not-connected branch here — the disconnected view is the CTA instead.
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

    // ---- buy / buyAndDraw ----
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
                // Bought cards now sit in the wallet — jump to my-cards waiting tab to draw them.
                router.push('/launch/scratchcard/my-cards?tab=waiting');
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
            const txStatus = Array.isArray(result) ? result[1] : null;
            const meta = Array.isArray(result) ? result[2] : null;
            if (tx && txStatus === 'success') {
                // Persist straight to the shared bucket (no watcher hook here) so my-cards picks it up.
                const persisted = await persistPendingFromReceipt({
                    config, txHash: tx,
                    abi: ScratchCardABI, eventName: 'ScratchCardDrawRequested',
                    addPending: persistBuyAndDraw, kind: 'buyAndDraw',
                    userRandomNumber: meta?.userRandomNumber, entropyProvider,
                    paidFeeWei: meta?.value,
                    fallbackTokenId: tokenId, fallbackQuantity: quantity,
                    coin: coinSnapshot,
                });
                // Null persist (receipt decode failed): the seq isn't tracked in the Drawing tab —
                // self-heal via the on-chain Drawn tab instead of landing on an empty drawing tab (F12).
                if (persisted) {
                    setGlobalToast({ status: 'success', subTitle: t('card.buyAndDrawToastSubTitle'), message: t('card.drawRequested') });
                    router.push('/launch/scratchcard/my-cards?tab=drawing');
                } else {
                    setGlobalToast({ status: 'success', subTitle: t('card.buyAndDrawToastSubTitle'), message: t('card.drawRequestedUntracked') });
                    router.push('/launch/scratchcard/my-cards?tab=drawn');
                }
            }
        } catch (e) {
            console.error(e);
            setGlobalToast({ status: 'error', subTitle: t('card.buyAndDrawToastSubTitle'), message: e?.shortMessage || e?.message || t('card.claimGenericFailure') });
        } finally {
            setActionLoading(false);
        }
    };

    const isBusy = actionLoading || sc.isLoading || sc.isPending || coinIsLoading || coinIsPending;

    // ---- render guards ----
    // Chain-independent placeholder until mounted (avoids SSR/client chain-split hydration mismatch).
    if (!mounted) return <FallbackCard title={t('card.pageTitleFallback')} message={t('card.loading')} muted />;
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
                            {/* Purchase page carries no draw flow (design §5) — held cards are drawn on my-cards. */}
                            <Link href="/launch/scratchcard/my-cards?tab=waiting" className="underline hover:text-fg whitespace-nowrap">{t('card.drawInMine')}</Link>
                        </div>
                    )}

                    <div className="flex items-center gap-3 mb-3">
                        <span className="text-xs uppercase tracking-wider text-fg-muted w-20 shrink-0">{t('card.quantity')}</span>
                        <QuantityStepper value={quantity} onChange={setQuantity} max={qtyMax} />
                    </div>

                    <MetricList className="mb-4">
                        {/* Price/total are intentionally shown in a FIXED "$" (USD), decoupled from
                            the selected pay coin — do NOT follow coinName here. Whole-token values →
                            isFormat=true so coinShow renders them as-is (never ÷10**decimals, which
                            would dust a "10" into "0.0000…01"). */}
                        <Metric label={t('card.metricUnitPrice')}>{usd(card.price, true)}</Metric>
                        <Metric label={t('card.metricTotal')}>{usd(totalCost, true)}</Metric>
                    </MetricList>

                    {isConnected ? (
                        <>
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

                            <label className="mb-4 flex items-center gap-2.5 cursor-pointer select-none rounded-md border border-border-subtle bg-white/[0.02] p-3">
                                <input
                                    type="checkbox"
                                    checked={drawImmediately}
                                    onChange={(e) => onToggleDraw(e.target.checked)}
                                    className={checkboxBase}
                                />
                                <Sparkles size={14} className="text-accent-cyan" />
                                <span className="text-sm text-fg">{t('card.drawImmediately')}</span>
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
                                        <><ShoppingCart size={16} /> {t('card.buyOnlyCta')} {quantity > 1 ? `× ${quantity}` : ''}</>
                                    )}
                                </WriteBtn>
                            </div>
                        </>
                    ) : (
                        <div className="mt-2">
                            <p className="mb-3 text-sm text-fg-secondary">{t('card.connectToBuy')}</p>
                            <ConnectWalletCta />
                        </div>
                    )}

                    {channelId > 0n && channelData && (
                        <div className="mt-3 flex justify-end">
                            <ChannelTag channelId={channelId} channelData={channelData} />
                        </div>
                    )}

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
                    {/* prizePool is a GLC WEI amount (18-dec, funded at issue — NOT the buyer's pay
                        coin) → isFormat=false so coinShow scales by GreatCoinDecimals(18), matching
                        the manage/detail/buy-card pages. Shown in fixed "$" like price/total. */}
                    <Metric label={t('card.prizePool')}>{usd(overview.prizePool, false)}</Metric>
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
