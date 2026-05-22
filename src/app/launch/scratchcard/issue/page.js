'use client';

import { useContext, useEffect, useMemo, useState } from 'react';
import { useAccount, useChainId, useConfig } from 'wagmi';
import { ArrowRight, Sparkles } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

import useAddress from '@/launch/hooks/address';
import useCoin from '@/launch/hooks/coin';
import useScratchCard from '@/launch/hooks/contracts/ScratchCard';
import { ScratchCardPayCoins, parseAmount, formatAmount, getCoinListByIsEth } from '@/launch/hooks/globalVars';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';

import CoinPicker from '@/launch/components/coinPicker';
import WriteBtn from '@/launch/components/writeBtn';
import { usePayCoin } from '@/launch/lottery/issue/components/payCoin';

import AwardEditor from '@/launch/scratchcard/components/AwardEditor';
import ProbabilityTable from '@/launch/scratchcard/components/ProbabilityTable';
import ProfitSummary from '@/launch/scratchcard/components/ProfitSummary';
import CardArtwork from '@/launch/scratchcard/components/CardArtwork';

import { calcStats, validateAwards, normalizeAwards, getTotalBonus } from '@/launch/scratchcard/lib/awards';

const STABLE_DECIMALS = 6; // USDT/USDC default

function StepHeader({ index, title, subtitle, right }) {
    return (
        <div className="mb-4 flex items-start justify-between gap-3 flex-wrap">
            <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[0.78rem] font-bold uppercase tracking-[0.18em] text-accent-cyan tabular-nums leading-none">
                        STEP 0{index}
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
    // ============ form state ============
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [priceStr, setPriceStr] = useState(''); // human price (USDC units)
    const [quantityStr, setQuantityStr] = useState('');
    const [awardRows, setAwardRows] = useState([{ prize: '', count: '' }]);
    const [payCoin, setPayCoin] = useState({});
    const [actionLoading, setActionLoading] = useState(false);

    const { address: accountAddress } = useAccount();
    const chainId = useChainId();
    const config = useConfig();
    const { ScratchCardContractAddress, CoinList, getApproveSpender, getIsEthCoin } = useAddress();
    const { getAllowance, getBalance } = useCoin();
    const setGlobalToast = useContext(SetGlobalToastContext);

    const {
        issueScratchCard,
        issueScratchCardWithSign,
        isLoading: scIsLoading,
        isPending: scIsPending,
    } = useScratchCard();

    const { payExecute, isLoading: coinIsLoading, isPending: coinIsPending } = usePayCoin(payCoin, setPayCoin);

    // pay-coin picker: only USDT/USDC for scratchcard (per plan §5.1 STEP 01)
    const stableCoinList = useMemo(() => {
        const stables = getCoinListByIsEth(false, CoinList);
        return Object.fromEntries(
            Object.entries(stables).filter(([k]) => ScratchCardPayCoins.includes(k)),
        );
    }, [CoinList]);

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
    }), [name, description, priceUnits, quantity, awardsAsUnits, payCoin]);

    // ============ submit ============
    // Hard errors block submission; warnings are advisory (e.g. lottery-style
    // subsidy cards where issuer wants prize pool >= revenue is legitimate).
    const formError = (() => {
        if (!name.trim()) return 'Card name required';
        if (name.length > 32) return 'Card name must be ≤ 32 characters';
        if (description.length > 200) return 'Description must be ≤ 200 characters';
        if (priceUnits == null || priceUnits === 0n) return 'Price must be > 0';
        if (quantity == null || quantity === 0n) return 'Quantity must be > 0';
        if (!payCoin?.name) return 'Select a pay coin (USDT or USDC)';
        if (!validation.ok) return validation.message;
        return null;
    })();

    const formWarning = (() => {
        if (formError) return null; // suppress while hard errors exist
        if (priceUnits != null && quantity != null && priceUnits > 0n && quantity > 0n &&
            totalBonus >= priceUnits * quantity) {
            return 'Prize pool ≥ revenue — no profit margin (allowed but unusual)';
        }
        return null;
    })();

    const issueExecute = async () => {
        if (formError) {
            setGlobalToast({ status: 'error', subTitle: 'Issue', message: formError });
            return;
        }
        setActionLoading(true);
        try {
            const issueParam = {
                name: name.trim(),
                image: '',
                description: description.trim(),
                price: priceUnits,
                quantity,
                awards: normalizeAwards(awardsAsUnits),
                payToken: payCoin.address,
                deadline: 0n, // overwritten by hook
            };

            // ScratchCard prices are stored as token UNITS on-chain (decimals applied
             // at issue time). Pass `asUnits: true` so payExecute doesn't double-parse.
            const tx = await payExecute(
                () => issueScratchCard(issueParam),
                () => issueScratchCardWithSign(issueParam, totalBonus),
                totalBonus,
                { asUnits: true },
            );

            if (tx) {
                setGlobalToast({ status: 'success', subTitle: 'Issue', message: 'Card issued. Redirecting…' });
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
                        <p className="text-sm text-fg-secondary">
                            ScratchCard contract not configured for this chain yet.
                        </p>
                        <p className="text-xs text-fg-muted mt-1">
                            Switch to a supported network or wait for deployment.
                        </p>
                    </div>
                </Section>
            </div>
        );
    }

    return (
        <div className="py-2">
            {/* ============ STEP 01 · basic info ============ */}
            <Section>
                <StepHeader index={1} title="Basic info" subtitle="Card name, description and stable-coin denomination." />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs uppercase tracking-wider text-fg-muted">Card name</label>
                        <input
                            type="text"
                            value={name}
                            maxLength={32}
                            placeholder="Lucky Star"
                            onChange={(e) => setName(e.target.value)}
                            className={inputCls}
                        />
                        <span className="text-[0.7rem] text-fg-muted">{name.length}/32</span>
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs uppercase tracking-wider text-fg-muted">Pay token</label>
                        <CoinPicker
                            value={payCoin.name || ''}
                            options={stableCoinList}
                            onChange={changeCoin}
                            sheetTitle="Select pay coin (stablecoin only)"
                        />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs uppercase tracking-wider text-fg-muted">Price per ticket</label>
                        <input
                            type="text"
                            inputMode="decimal"
                            value={priceStr}
                            placeholder="1.00"
                            onChange={(e) => setPriceStr(e.target.value.replace(/[^0-9.]/g, ''))}
                            className={inputCls}
                        />
                        <span className="text-[0.7rem] text-fg-muted">{payCoin?.name || '—'} per card</span>
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs uppercase tracking-wider text-fg-muted">Total quantity</label>
                        <input
                            type="text"
                            inputMode="numeric"
                            value={quantityStr}
                            placeholder="1000"
                            onChange={(e) => setQuantityStr(e.target.value.replace(/[^0-9]/g, ''))}
                            className={inputCls}
                        />
                        <span className="text-[0.7rem] text-fg-muted">total cards to issue</span>
                    </div>
                </div>
                <div className="mt-4 flex flex-col gap-1.5">
                    <label className="text-xs uppercase tracking-wider text-fg-muted">Description</label>
                    <textarea
                        value={description}
                        maxLength={200}
                        placeholder="Optional — rules, theme, lore."
                        onChange={(e) => setDescription(e.target.value)}
                        className={cn(inputCls, 'min-h-[60px] resize-y')}
                    />
                    <span className="text-[0.7rem] text-fg-muted">{description.length}/200</span>
                </div>
            </Section>

            {/* ============ STEP 02 · awards table ============ */}
            <Section>
                <StepHeader index={2} title="Award tiers" subtitle={`Up to 32 winning tiers. Empty count is derived (quantity − sum(counts)).`} />
                <AwardEditor
                    rows={awardRows}
                    onChange={setAwardRows}
                    quantity={quantity ?? 0n}
                    coinName={payCoin?.name || ''}
                />
            </Section>

            {/* ============ STEP 03 · probability + profit ============ */}
            <Section>
                <StepHeader index={3} title="Probability & profit preview" subtitle="Live computed from awards × quantity × price. No on-chain calls." />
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
                        Fill in price, quantity and at least one award tier to see preview.
                    </div>
                )}
            </Section>

            {/* ============ STEP 04 · card design preview ============ */}
            <Section>
                <StepHeader index={4} title="Card design" subtitle="Auto-generated from card metadata. Deterministic — same inputs always render the same card." />
                <div className="flex flex-col md:flex-row items-start gap-5">
                    <CardArtwork card={cardDraft} coinName={payCoin?.name || ''} formatAmount={formatTokenAmount} />
                    <div className="text-sm text-fg-muted space-y-2 flex-1">
                        <p>
                            MVP only supports auto-generated artwork. The card SVG is rendered locally
                            from <code>name + description + payToken + chainId + tokenId</code>.
                            Nothing image-related is uploaded or stored on-chain.
                        </p>
                        <p className="text-xs">
                            Each card&apos;s actual <code>tokenId</code> is assigned at issue time, so the
                            preview here uses <code>0</code> as a placeholder.
                        </p>
                    </div>
                </div>
            </Section>

            {/* ============ STEP 05 · confirm + issue ============ */}
            <Section>
                <StepHeader index={5} title="Confirm & issue" subtitle="Review costs and submit the on-chain transaction." />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
                    <SummaryCard label="Upfront cost (prize pool)" value={`${formatTokenAmount(totalBonus)} ${payCoin?.name || ''}`} sub="Issuer pays this on issue tx" highlight="warning" />
                    <SummaryCard label="Total quantity" value={quantity?.toString() ?? '—'} sub="Cards to be created" />
                    <SummaryCard label="Award tiers" value={`${normalizeAwards(awardsAsUnits).length} / 32`} />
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
                        <span>Issue ScratchCard</span>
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
