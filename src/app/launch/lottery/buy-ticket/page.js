'use client';

import { useState, useEffect } from 'react'
import { Sparkles } from 'lucide-react'

import { Multiple } from './components/multiple'
import { BallSelect, BallGroup, sumCount } from './components/ball'
import { PayCoin } from './components/payCoin'
import Issue from './components/issue'
import Channel from './components/channel'

import usePrizePool from '@/launch/hooks/contracts/PrizePool'
import { PricePerCount, formatAmount } from '@/launch/hooks/globalVars'
import { amount, usd } from '@/launch/components/coinShow'
import { checkboxBase } from '@/launch/components/inputStyles'
import { cn } from '@/lib/cn'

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
        <section className={cn(
            'rounded-lg border border-border-subtle',
            'bg-gradient-to-b from-white/[0.03] to-white/[0.01] backdrop-blur-sm',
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
    const [numberList, setNumberList] = useState([]);
    const [multiple, setMultiple] = useState(1);
    const [payCoin, setPayCoin] = useState({});
    const [channel, setChannel] = useState(0);
    const [drawImmediately, setDrawImmediately] = useState(true);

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
                    <span className="text-[0.78rem] font-semibold uppercase tracking-[0.18em] text-fg leading-none">Prize pool</span>
                    <p className="mt-1.5 text-sm text-fg-secondary">Total pool = contract pool + all positions' remaining. Jackpot = 40% of total.</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <StatCard label="Total pool" value={`${formatAmount(totalPool, 18)} GLC`} />
                    <StatCard label="Jackpot pool (40%)" value={`${formatAmount(jackpotPool, 18)} GLC`} />
                </div>
            </Section>

            {/* STEP 01 · pick numbers */}
            <Section>
                <StepHeader index={1} title="Pick numbers" subtitle="Choose 6+ blue and 1+ red. Click a blue ball again to make it brave." />
                <BallSelect numberList={numberList} setNumberList={setNumberList} />
                {numberList.length > 0 && (
                    <div className="mt-5"><BallGroup numberList={numberList} setNumberList={setNumberList} /></div>
                )}
            </Section>

            {/* STEP 02 · multiple */}
            <Section>
                <StepHeader index={2} title="Set multiple" />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Multiple multiple={multiple} setMultiple={setMultiple} />
                </div>
                <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3">
                    <StatCard label="Sum count" value={amount(sumTotalCount(), true)} sub={`${sumCount(numberList).toString()} balls × ${multiple} multiple`} />
                    <StatCard label="Sum price" value={usd(sumTotalPrice(), true)} sub={`${sumTotalCount().toString()} × ${Number(PricePerCount)} per count`} />
                </div>
            </Section>

            {/* STEP 03 · pay & confirm */}
            <Section>
                <StepHeader index={3} title="Pay & confirm" />
                <PayCoin payCoin={payCoin} setPayCoin={setPayCoin} />

                <div className="mt-5 flex flex-col gap-3">
                    <Channel channel={channel} setChannel={setChannel} />

                    <label className="flex items-center gap-2.5 cursor-pointer select-none rounded-md border border-border-subtle bg-white/[0.02] p-3">
                        <input
                            type="checkbox"
                            checked={drawImmediately}
                            onChange={(e) => setDrawImmediately(e.target.checked)}
                            className={checkboxBase}
                        />
                        <Sparkles size={14} className="text-accent-cyan" />
                        <span className="text-sm text-fg">Draw immediately after issue</span>
                        <span className="text-xs text-fg-muted">(pays a Pyth entropy fee; overpaid fee auto-refunds)</span>
                    </label>

                    <Issue
                        numberList={numberList}
                        setNumberList={setNumberList}
                        multiple={multiple}
                        payCoin={payCoin}
                        setPayCoin={setPayCoin}
                        channel={channel}
                        drawImmediately={drawImmediately}
                    />
                </div>
            </Section>
        </div>
    );
}
