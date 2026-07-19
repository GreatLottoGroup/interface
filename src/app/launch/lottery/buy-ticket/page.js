'use client';

import { useState, useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { Sparkles } from 'lucide-react'

import { Multiple } from './components/multiple'
import { BallSelect, BallGroup, sumCount } from './components/ball'
import { PayCoin } from '@/launch/components/payCoin'
import Issue from './components/issue'
import PrizeTierTable from './components/PrizeTierTable'
import ChannelTag from '@/launch/components/channelTag'
import ConnectWalletCta from '@/launch/components/connectWalletCta'
import EntropyFeeHint from '@/launch/components/EntropyFeeHint'
import { useChannelAttribution } from '@/launch/hooks/channelAttribution'
import useHydratedIsConnected from '@/launch/hooks/useHydratedIsConnected'
import usePersistedBool from '@/launch/hooks/usePersistedBool'
import { LOTTERY_DRAW_KEY } from '@/launch/lib/uiPrefs'

import usePrizePool from '@/launch/hooks/contracts/PrizePool'
import useAddress from '@/launch/hooks/address'
import useEntropyFee from '@/launch/hooks/useEntropyFee'
import { PricePerCount } from '@/launch/hooks/globalVars'
import { amount, usd, glc } from '@/launch/components/coinShow'
import { checkboxBase } from '@/launch/components/inputStyles'
import { cn } from '@/lib/cn'

import GreatLottoABI from '@/abi/GreatLotto.json'

function StepHeader({ index, title, subtitle, right, stepLabel }) {
    return (
        <div className="mb-4 flex items-start justify-between gap-3 flex-wrap">
            <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[0.78rem] font-bold uppercase tracking-[0.18em] text-accent-cyan tabular-nums leading-none">
                        {stepLabel}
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
        <section className={cn(
            'rounded-lg border border-border-subtle',
            // NOTE: no `backdrop-blur` here on purpose. iOS Safari caches a backdrop-filter
            // layer and fails to repaint descendant text when React updates it (SUM PRICE /
            // SUM COUNT froze after Confirm until a scroll forced a reflow — desktop is fine).
            // The blur was imperceptible over the solid dark page bg anyway, so we drop it.
            'bg-gradient-to-b from-white/[0.03] to-white/[0.01]',
            'p-4 md:p-6 mb-5', className,
        )}>
            {children}
        </section>
    );
}

function StatCard({ label, value, sub }) {
    return (
        <div className="rounded-md border border-border-subtle bg-white/[0.02] p-3">
            <div className="text-xs uppercase tracking-wider text-fg-muted mb-1">{label}</div>
            <div className="text-base font-semibold text-fg">{value}</div>
            {sub && <div className="text-xs text-fg-muted mt-1">{sub}</div>}
        </div>
    );
}

export default function IssueTicket() {
    const t = useTranslations('Lottery.buyTicket');
    const isConnected = useHydratedIsConnected();
    const [numberList, setNumberList] = useState([]);
    const [multiple, setMultiple] = useState(1);
    const [payCoin, setPayCoin] = useState({});
    // Shared, on-chain-validated channel attribution (survives navigation). BigInt (0n = none).
    const { channelId, channelData } = useChannelAttribution();
    // Persisted per product (own key, NOT shared with the scratchcard buy flow — deliberate).
    const [drawImmediately, setDrawImmediately] = usePersistedBool(LOTTERY_DRAW_KEY, true);

    // Native Pyth entropy fee shown only when buying-and-drawing in the same tx (mirrors
    // scratchcard's buy page). The fee that actually funds the tx is read FRESH at submit
    // (design D6, see Issue → issueTicketAndDraw); this quote is display-only.
    const { GreatLottoContractAddress } = useAddress();
    const fee = useEntropyFee({ contractAddress: GreatLottoContractAddress, abi: GreatLottoABI, feeFn: 'getEntropyFee', enabled: !!GreatLottoContractAddress });

    const { getContractPool, getTotalPoolRemaining } = usePrizePool();
    const [pool, setPool] = useState({ contract: 0n, remaining: 0n });
    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                const [cp, tr] = await Promise.all([getContractPool(), getTotalPoolRemaining()]);
                if (!alive) return;
                setPool({ contract: BigInt(cp ?? 0), remaining: BigInt(tr ?? 0) });
            } catch (e) { /* pool display best-effort */ }
        })();
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const totalPool = pool.contract + pool.remaining;
    const jackpotPool = totalPool * 40n / 100n;

    const sumTotalCount = () => sumCount(numberList) * BigInt(multiple);
    const sumTotalPrice = () => sumTotalCount() * PricePerCount; // stablecoin units

    return (
        <div className="py-2">
            {/* prize pool overview */}
            <Section>
                <div className="mb-4">
                    <span className="text-[0.78rem] font-semibold uppercase tracking-[0.18em] text-fg leading-none">{t('prizePool.title')}</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <StatCard label={t('prizePool.totalPool')} value={glc(totalPool)} />
                    <StatCard label={t('prizePool.jackpotPool')} value={glc(jackpotPool)} />
                </div>
            </Section>

            {/* STEP 01 · pick numbers */}
            <Section>
                <StepHeader stepLabel={t('step.label', { index: '01' })} title={t('step.pickNumbers')} subtitle='' />
                <BallSelect numberList={numberList} setNumberList={setNumberList} />
                {numberList.length > 0 && (
                    <div className="mt-5"><BallGroup numberList={numberList} setNumberList={setNumberList} /></div>
                )}
            </Section>

            {/* STEP 02 · multiple */}
            <Section>
                <StepHeader stepLabel={t('step.label', { index: '02' })} title={t('step.setMultiple')} />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Multiple multiple={multiple} setMultiple={setMultiple} />
                </div>
                <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3">
                    <StatCard label={t('stats.sumCount')} value={amount(sumTotalCount(), true)} sub={t('stats.sumCountSub', { balls: sumCount(numberList).toString(), multiple })} />
                    <StatCard label={t('stats.sumPrice')} value={usd(sumTotalPrice(), true)} sub={t('stats.sumPriceSub', { count: sumTotalCount().toString(), price: Number(PricePerCount) })} />
                </div>
            </Section>

            {/* STEP 03 · pay & confirm */}
            <Section>
                <StepHeader stepLabel={t('step.label', { index: '03' })} title={t('step.payConfirm')} />
                {isConnected ? (
                    <>
                        <PayCoin payCoin={payCoin} setPayCoin={setPayCoin} />

                        <div className="mt-5 flex flex-col gap-3">

                            <label className="flex items-center gap-2.5 cursor-pointer select-none rounded-md border border-border-subtle bg-white/[0.02] p-3">
                                <input
                                    type="checkbox"
                                    checked={drawImmediately}
                                    onChange={(e) => setDrawImmediately(e.target.checked)}
                                    className={checkboxBase}
                                />
                                <Sparkles size={14} className="text-accent-cyan" />
                                <span className="text-sm text-fg">{t('drawImmediately')}</span>
                            </label>

                            {drawImmediately && (
                                <EntropyFeeHint
                                    fee={fee.fee}
                                    withBuffer={fee.withBuffer}
                                    loading={fee.loading}
                                    error={fee.error}
                                    onRefresh={fee.refresh}
                                />
                            )}

                            <Issue
                                numberList={numberList}
                                setNumberList={setNumberList}
                                multiple={multiple}
                                payCoin={payCoin}
                                setPayCoin={setPayCoin}
                                channelId={channelId}
                                drawImmediately={drawImmediately}
                            />

                            {channelId > 0n && channelData && (
                                <div className="flex justify-end">
                                    <ChannelTag channelId={channelId} channelData={channelData} />
                                </div>
                            )}
                        </div>
                    </>
                ) : (
                    <div className="mt-2">
                        <p className="mb-3 text-sm text-fg-secondary">{t('connectToPay')}</p>
                        <ConnectWalletCta />
                    </div>
                )}
            </Section>

            {/* prize tiers · 中奖等级 */}
            <Section>
                <div className="mb-4">
                    <span className="text-[0.78rem] font-semibold uppercase tracking-[0.18em] text-fg leading-none">{t('prizeTiers.title')}</span>
                    <p className="mt-1.5 text-sm text-fg-secondary">{t('prizeTiers.subtitle')}</p>
                </div>
                <PrizeTierTable jackpotPool={jackpotPool} />
            </Section>
        </div>
    );
}
