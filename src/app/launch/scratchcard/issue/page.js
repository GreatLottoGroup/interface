'use client';

import { useContext, useEffect, useMemo, useState } from 'react';
import { useAccount, useChainId, useConfig } from 'wagmi';
import { useTranslations } from 'next-intl';
import { ArrowRight, Sparkles } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

import useAddress from '@/launch/hooks/address';
import useCoin from '@/launch/hooks/coin';
import useScratchCard from '@/launch/hooks/contracts/ScratchCard';
import { ScratchCardPayCoins, parseAmount, formatAmount } from '@/launch/hooks/globalVars';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';

import CoinPicker from '@/launch/components/coinPicker';
import WriteBtn from '@/launch/components/writeBtn';
import { usePayCoin } from '@/launch/lottery/issue/components/payCoin';

import AwardEditor from '@/launch/scratchcard/components/AwardEditor';
import ProbabilityTable from '@/launch/scratchcard/components/ProbabilityTable';
import ProfitSummary from '@/launch/scratchcard/components/ProfitSummary';
import CardArtwork from '@/launch/scratchcard/components/CardArtwork';

import { calcStats, validateAwards, normalizeAwards, getTotalBonus } from '@/launch/scratchcard/lib/awards';

const STABLE_DECIMALS = 6; // USDC default

// 推荐主题 hue（与合约 ColorPalette / doc 视觉定稿一致）。0=自动派生不在此列。
const THEME_HUES = [
    { key: 'gold', hue: 46 },
    { key: 'coral', hue: 18 },
    { key: 'aqua', hue: 175 },
    { key: 'emerald', hue: 152 },
    { key: 'azure', hue: 215 },
    { key: 'violet', hue: 258 },
    { key: 'magenta', hue: 318 },
];

function StepHeader({ index, title, subtitle, right, stepLabel = 'STEP' }) {
    return (
        <div className="mb-4 flex items-start justify-between gap-3 flex-wrap">
            <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[0.78rem] font-bold uppercase tracking-[0.18em] text-accent-cyan tabular-nums leading-none">
                        {stepLabel} 0{index}
                    </span>
                    <span className="text-[0.78rem] font-semibold uppercase tracking-[0.18em] text-fg leading-none">
                        {title}
                    </span>
                </div>
                {subtitle && <p className="mt-1.5 text-sm text-fg-secondary">{subtitle}</p>}
            </div>
            {right}
        </div>
    );
}

function Section({ children, className }) {
    return (
        <section
            className={cn(
                'rounded-lg border border-border-subtle',
                'bg-gradient-to-b from-white/[0.03] to-white/[0.01]',
                'backdrop-blur-sm',
                'p-4 md:p-6',
                'mb-5',
                className,
            )}
        >
            {children}
        </section>
    );
}

const inputCls = cn(
    'w-full bg-bg-overlay/50 border border-border-subtle rounded',
    'px-3 py-2 text-sm font-mono text-fg',
    'focus:outline-none focus:border-accent-cyan/50',
    'placeholder:text-fg-muted/50',
);

export default function ScratchCardIssue() {
    const t = useTranslations('ScratchCard.issue');
    // ============ form state ============
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [priceStr, setPriceStr] = useState(''); // human price (USDC units)
    const [quantityStr, setQuantityStr] = useState('');
    const [awardRows, setAwardRows] = useState([{ prize: '', count: '' }]);
    const [payCoin, setPayCoin] = useState({});
    const [hue, setHue] = useState(0); // 卡面主色相；0 = 自动（按 keccak256(tokenId,name) 派生）
    const [actionLoading, setActionLoading] = useState(false);

    const { address: accountAddress } = useAccount();
    const chainId = useChainId();
    const config = useConfig();
    const { ScratchCardContractAddress, CoinList, getApproveSpender } = useAddress();
    const { getAllowance, getBalance } = useCoin();
    const setGlobalToast = useContext(SetGlobalToastContext);

    const {
        issueScratchCard,
        issueScratchCardWithSign,
        isLoading: scIsLoading,
        isPending: scIsPending,
    } = useScratchCard();

    const { payExecute, isLoading: coinIsLoading, isPending: coinIsPending } = usePayCoin(payCoin, setPayCoin);

    // pay-coin picker: scratchcard-allowed coins only. CoinPicker expects an array of coin
    // names — filter the CoinList keys directly. (The previous Object.fromEntries/Object.entries
    // wrapping keyed on array indices, producing an object that crashed CoinPicker's options.map.)
    const stableCoinList = useMemo(
        () => Object.keys(CoinList).filter((name) => ScratchCardPayCoins.includes(name)),
        [CoinList],
    );

    const changeCoin = async (key) => {
        if (!key) {
            setPayCoin({});
            return;
        }
        const data = { ...CoinList[key], name: key };
        if (data.address) {
            data.allowance = await getAllowance(getApproveSpender(key), data.address);
            data.balance = await getBalance(null, data.address);
        }
        setPayCoin(data);
    };

    useEffect(() => {
        // Reset coin selection on account / chain change so we don't carry a
        // stale token address from a different network.
        setPayCoin({});
    }, [accountAddress, chainId]);

    // ============ derived ============
    const decimals = payCoin?.decimals ?? STABLE_DECIMALS;
    const priceUnits = useMemo(() => safeParseAmount(priceStr, decimals), [priceStr, decimals]);
    const quantity = useMemo(() => safeBigInt(quantityStr), [quantityStr]);

    // award rows store strings of HUMAN prize values; convert to token units before validate/calc
    const awardsAsUnits = useMemo(
        () => awardRows.map((r) => ({
            prize: r.prize ? safeParseAmount(r.prize, decimals)?.toString?.() ?? '' : '',
            count: r.count,
        })),
        [awardRows, decimals],
    );

    const stats = useMemo(() => {
        if (priceUnits == null || quantity == null) return null;
        try {
            return calcStats(awardsAsUnits, quantity, priceUnits);
        } catch {
            return null;
        }
    }, [awardsAsUnits, priceUnits, quantity]);

    const validation = useMemo(() => validateAwards(awardsAsUnits, quantity || 0n), [awardsAsUnits, quantity]);
    const totalBonus = useMemo(() => {
        try { return getTotalBonus(awardsAsUnits); } catch { return 0n; }
    }, [awardsAsUnits]);

    const formatTokenAmount = (units) => {
        if (units == null) return '—';
        try {
            return formatAmount(BigInt(units), decimals);
        } catch {
            return units.toString();
        }
    };

    const cardDraft = useMemo(() => ({
        name,
        description,
        image: '',
        price: priceUnits ?? 0n,
        quantity: quantity ?? 0n,
        awards: normalizeAwards(awardsAsUnits),
        payToken: payCoin?.address ?? '',
        tokenId: 0n,
        hue,
    }), [name, description, priceUnits, quantity, awardsAsUnits, payCoin, hue]);

    // ============ submit ============
    // Hard errors block submission; warnings are advisory (e.g. lottery-style
    // subsidy cards where issuer wants prize pool >= revenue is legitimate).
    const formError = (() => {
        if (!name.trim()) return t('errCardNameRequired');
        if (name.length > 32) return t('errCardNameTooLong');
        if (description.length > 200) return t('errDescTooLong');
        if (priceUnits == null || priceUnits === 0n) return t('errPriceZero');
        if (quantity == null || quantity === 0n) return t('errQuantityZero');
        if (!payCoin?.name) return t('errPayCoinMissing');
        if (!validation.ok) return validation.message;
        return null;
    })();

    const formWarning = (() => {
        if (formError) return null; // suppress while hard errors exist
        if (priceUnits != null && quantity != null && priceUnits > 0n && quantity > 0n &&
            totalBonus >= priceUnits * quantity) {
            return t('warnNoMargin');
        }
        return null;
    })();

    const issueExecute = async () => {
        if (formError) {
            setGlobalToast({ status: 'error', subTitle: t('toastSubTitle'), message: formError });
            return;
        }
        setActionLoading(true);
        try {
            // The contract takes price & award prizes in WHOLE TOKEN units (it scales by
            // 10**decimals internally via GreatLottoCoin.getAmount — see AwardUtils / PrizePool
            // and the Foundry tests which issue with price=1, awards=[[10,1],[1,5]]). The form
            // works in wei (priceUnits / awardsAsUnits) for display + stats, so convert back to
            // whole tokens here. (Previously we sent wei, which the contract scaled a second
            // time → ERC20InsufficientBalance from a ~10**decimals over-charge.)
            const scale = 10n ** BigInt(decimals);
            const toWhole = (wei) => BigInt(wei) / scale;
            const issueParam = {
                name: name.trim(),
                image: '',
                description: description.trim(),
                price: toWhole(priceUnits),
                quantity,
                awards: normalizeAwards(awardsAsUnits).map(([p, c]) => [toWhole(p), c]),
                payToken: payCoin.address,
                deadline: 0n, // overwritten by hook
                hue, // 卡面主色相（0=自动派生）
            };

            // totalBonus is the wei amount actually pulled from the creator (== getAmount(sum of
            // whole-token prizes) on-chain), so it stays in wei for the balance/allowance check.
            const tx = await payExecute(
                () => issueScratchCard(issueParam),
                () => issueScratchCardWithSign(issueParam, totalBonus),
                totalBonus,
                { asUnits: true },
            );

            if (tx) {
                setGlobalToast({ status: 'success', subTitle: t('toastSubTitle'), message: t('toastSuccess') });
                // Reset for clarity (user navigates to manage to find it)
                setName('');
                setDescription('');
                setPriceStr('');
                setQuantityStr('');
                setAwardRows([{ prize: '', count: '' }]);
            }
        } finally {
            setActionLoading(false);
        }
    };

    const submitDisabled = !!formError;
    const isSubmitting = actionLoading || scIsLoading || coinIsLoading || scIsPending || coinIsPending;

    // chain not configured
    if (!ScratchCardContractAddress) {
        return (
            <div className="py-2">
                <Section>
                    <div className="text-center py-8">
                        <Sparkles className="mx-auto mb-3 text-fg-muted" size={28} />
                        <p className="text-sm text-fg-secondary">{t('contractNotConfigured')}</p>
                        <p className="text-xs text-fg-muted mt-1">{t('switchNetwork')}</p>
                    </div>
                </Section>
            </div>
        );
    }

    const stepLabel = t('stepLabel');
    return (
        <div className="py-2">
            {/* ============ STEP 01 · basic info ============ */}
            <Section>
                <StepHeader index={1} stepLabel={stepLabel} title={t('step01Title')} subtitle={t('step01Subtitle')} />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs uppercase tracking-wider text-fg-muted">{t('labelCardName')}</label>
                        <input
                            type="text"
                            value={name}
                            maxLength={32}
                            placeholder={t('placeholderName')}
                            onChange={(e) => setName(e.target.value)}
                            className={inputCls}
                        />
                        <span className="text-[0.7rem] text-fg-muted">{name.length}/32</span>
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs uppercase tracking-wider text-fg-muted">{t('labelPayToken')}</label>
                        <CoinPicker
                            value={payCoin.name || ''}
                            options={stableCoinList}
                            onChange={changeCoin}
                            sheetTitle={t('coinPickerTitle')}
                        />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs uppercase tracking-wider text-fg-muted">{t('labelPrice')}</label>
                        <input
                            type="text"
                            inputMode="numeric"
                            value={priceStr}
                            placeholder={t('placeholderPrice')}
                            // Whole tokens only — the contract stores price as an integer token
                            // count (scaled by 10**decimals on-chain). Stripping '.' here prevents
                            // a fractional entry being silently floored at submit (toWhole).
                            onChange={(e) => setPriceStr(e.target.value.replace(/[^0-9]/g, ''))}
                            className={inputCls}
                        />
                        <span className="text-[0.7rem] text-fg-muted">{t('hintPricePerCard', { coin: payCoin?.name || '—' })}</span>
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs uppercase tracking-wider text-fg-muted">{t('labelQuantity')}</label>
                        <input
                            type="text"
                            inputMode="numeric"
                            value={quantityStr}
                            placeholder={t('placeholderQty')}
                            onChange={(e) => setQuantityStr(e.target.value.replace(/[^0-9]/g, ''))}
                            className={inputCls}
                        />
                        <span className="text-[0.7rem] text-fg-muted">{t('hintTotalCards')}</span>
                    </div>
                </div>
                <div className="mt-4 flex flex-col gap-1.5">
                    <label className="text-xs uppercase tracking-wider text-fg-muted">{t('labelDescription')}</label>
                    <textarea
                        value={description}
                        maxLength={200}
                        placeholder={t('placeholderDesc')}
                        onChange={(e) => setDescription(e.target.value)}
                        className={cn(inputCls, 'min-h-[60px] resize-y')}
                    />
                    <span className="text-[0.7rem] text-fg-muted">{description.length}/200</span>
                </div>
                {/* 卡面主色相：7 个推荐主题 hue + 自动（0=按 keccak256(tokenId,name) 派生避脏带） */}
                <div className="mt-4 flex flex-col gap-1.5">
                    <label className="text-xs uppercase tracking-wider text-fg-muted">{t('labelHue')}</label>
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setHue(0)}
                            className={cn(
                                'h-8 px-3 rounded-md text-xs font-medium border transition-colors',
                                hue === 0 ? 'border-accent-cyan text-fg' : 'border-border text-fg-muted hover:text-fg',
                            )}
                        >
                            {t('hueAuto')}
                        </button>
                        {THEME_HUES.map((h) => (
                            <button
                                key={h.hue}
                                type="button"
                                title={`${h.key} · hue ${h.hue}`}
                                onClick={() => setHue(h.hue)}
                                className={cn(
                                    'h-8 w-8 rounded-md border-2 transition-transform',
                                    hue === h.hue ? 'border-accent-cyan scale-110' : 'border-transparent',
                                )}
                                style={{ background: `hsl(${h.hue} 65% 52%)` }}
                            />
                        ))}
                    </div>
                    <span className="text-[0.7rem] text-fg-muted">{t('hintHue')}</span>
                </div>
            </Section>

            {/* ============ STEP 02 · awards table ============ */}
            <Section>
                <StepHeader index={2} stepLabel={stepLabel} title={t('step02Title')} subtitle={t('step02Subtitle')} />
                <AwardEditor
                    rows={awardRows}
                    onChange={setAwardRows}
                    quantity={quantity ?? 0n}
                    coinName={payCoin?.name || ''}
                />
            </Section>

            {/* ============ STEP 03 · probability + profit ============ */}
            <Section>
                <StepHeader index={3} stepLabel={stepLabel} title={t('step03Title')} subtitle={t('step03Subtitle')} />
                {stats ? (
                    <>
                        <div className="mb-5">
                            <ProbabilityTable
                                tiers={stats.tiers}
                                emptyCount={stats.emptyCount}
                                formatAmount={formatTokenAmount}
                            />
                        </div>
                        <ProfitSummary stats={stats} formatAmount={formatTokenAmount} coinName={payCoin?.name || ''} />
                    </>
                ) : (
                    <div className="text-sm text-fg-muted py-6 text-center">
                        {t('previewMissing')}
                    </div>
                )}
            </Section>

            {/* ============ STEP 04 · card design preview ============ */}
            <Section>
                <StepHeader index={4} stepLabel={stepLabel} title={t('step04Title')} subtitle={t('step04Subtitle')} />
                <div className="flex flex-col md:flex-row items-start gap-5">
                    <CardArtwork card={cardDraft} coinName={payCoin?.name || ''} formatAmount={formatTokenAmount} />
                    <div className="text-sm text-fg-muted space-y-2 flex-1">
                        <p>{t.rich('designNoteA', { code: (chunks) => <code>{chunks}</code> })}</p>
                        <p className="text-xs">{t.rich('designNoteB', { code: (chunks) => <code>{chunks}</code> })}</p>
                    </div>
                </div>
            </Section>

            {/* ============ STEP 05 · confirm + issue ============ */}
            <Section>
                <StepHeader index={5} stepLabel={stepLabel} title={t('step05Title')} subtitle={t('step05Subtitle')} />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
                    <SummaryCard label={t('summaryUpfront')}  value={`${formatTokenAmount(totalBonus)} ${payCoin?.name || ''}`} sub={t('summaryUpfrontSub')} highlight="warning" />
                    <SummaryCard label={t('summaryQuantity')} value={quantity?.toString() ?? '—'} sub={t('summaryQuantitySub')} />
                    <SummaryCard label={t('summaryTiers')}    value={`${normalizeAwards(awardsAsUnits).length} / 32`} />
                </div>
                {formError && (
                    <div className="mb-3 text-xs text-danger bg-danger/10 border border-danger/30 rounded-md px-3 py-2">
                        {formError}
                    </div>
                )}
                {formWarning && (
                    <div className="mb-3 text-xs text-warning bg-warning/10 border border-warning/30 rounded-md px-3 py-2">
                        ⚠ {formWarning}
                    </div>
                )}
                <div className="flex justify-end">
                    <WriteBtn
                        action={issueExecute}
                        isLoading={isSubmitting}
                        disabled={submitDisabled}
                        variant="primary"
                        size="lg"
                        className={cn('w-full md:w-auto md:min-w-[240px] md:px-8', submitDisabled && 'opacity-50 cursor-not-allowed')}
                    >
                        <span>{t('submitCta')}</span>
                        <ArrowRight size={18} />
                    </WriteBtn>
                </div>
            </Section>
        </div>
    );
}

function SummaryCard({ label, value, sub, highlight }) {
    return (
        <div className="rounded-md border border-border-subtle bg-white/[0.02] p-3">
            <div className="text-xs uppercase tracking-wider text-fg-muted mb-1">{label}</div>
            <div className={cn('text-base font-semibold font-mono',
                highlight === 'warning' && 'text-warning',
                highlight === 'success' && 'text-success',
                highlight === 'danger' && 'text-danger',
                !highlight && 'text-fg',
            )}>
                {value}
            </div>
            {sub && <div className="text-xs text-fg-muted mt-1">{sub}</div>}
        </div>
    );
}

function safeBigInt(s) {
    if (!s || typeof s !== 'string') return null;
    try {
        return BigInt(s);
    } catch {
        return null;
    }
}

function safeParseAmount(s, decimals) {
    if (!s || typeof s !== 'string') return null;
    try {
        return parseAmount(s, decimals);
    } catch {
        return null;
    }
}
