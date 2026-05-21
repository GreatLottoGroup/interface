'use client';

import { useState, useEffect } from 'react'
import { RefreshCw } from 'lucide-react'

import { Multiple, Periods } from './components/multiple'
import { BallSelect, BallGroup, sumCount } from './components/ball'
import BlockNumberSelect from './components/blockNumber'
import { PayCoin } from './components/payCoin'
import Issue from './components/issue'
import Channel from './components/channel'
import TotalShow from './components/totalShow'

import useCurrentBlock from '@/launch/hooks/currentBlock'
import useDaoCoin from '@/launch/hooks/contracts/DaoCoin'
import { PricePerCount, PricePerCountEth, formatAmount, parseAmount } from '@/launch/hooks/globalVars'
import { amount, usd, eth, gldc } from '@/launch/components/coinShow'
import { Button } from '@/components/ui/button'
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
                {subtitle && (
                    <p className="mt-1.5 text-sm text-fg-secondary">{subtitle}</p>
                )}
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
                className
            )}
        >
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
    const [multiple,   setMultiple]   = useState(1);
    const [periods,    setPeriods]    = useState(1);
    const [lotteryBlockNumber, setLotteryBlockNumber] = useState(0);
    const [payCoin,    setPayCoin]    = useState({});
    const [channel,    setChannel]    = useState(0);
    const [isEth,      setIsEth]      = useState(false);
    const [daoReward,  setDaoReward]  = useState(0);

    const { currentBlock, setCurrentBlock } = useCurrentBlock();
    const { getMintShares } = useDaoCoin();

    const sumTotalCount = () => sumCount(numberList) * BigInt(multiple * periods);
    const getPricePerCount = () => isEth ? formatAmount(PricePerCountEth) * 1 : Number(PricePerCount);
    const sumTotalPrice = () => {
        const price = isEth ? PricePerCountEth : PricePerCount;
        return sumTotalCount() * price;
    };

    const refreshDaoReward = async () => {
        let price = sumTotalPrice();
        if (!isEth) price = parseAmount(sumTotalPrice());
        if (price > 0) {
            const reward = await getMintShares(price, isEth);
            setDaoReward(reward);
        } else {
            setDaoReward(0);
        }
    };

    useEffect(() => {
        refreshDaoReward();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [numberList, multiple, periods, isEth]);

    return (
        <div className="py-2">
            {/* ============ STEP 01 · pick numbers ============ */}
            <Section>
                <StepHeader
                    index={1}
                    title="Pick numbers"
                    subtitle="Choose 6+ blue and 1+ red. Click a blue ball again to make it brave."
                />
                <BallSelect numberList={numberList} setNumberList={setNumberList} />
                {numberList.length > 0 && (
                    <div className="mt-5">
                        <BallGroup numberList={numberList} setNumberList={setNumberList} />
                    </div>
                )}
            </Section>

            {/* ============ STEP 02 · configure draw ============ */}
            <Section>
                <StepHeader
                    index={2}
                    title="Configure draw"
                    right={
                        <div className="flex items-center gap-2 text-xs text-fg-muted">
                            <span className="uppercase tracking-wider">Current block</span>
                            <span className="font-mono text-fg">{currentBlock?.number?.toString() || '—'}</span>
                            <button
                                type="button"
                                onClick={() => setCurrentBlock()}
                                aria-label="Reload current block"
                                className="h-7 w-7 grid place-items-center rounded text-fg-secondary hover:text-fg hover:bg-bg-overlay"
                            >
                                <RefreshCw size={13} />
                            </button>
                        </div>
                    }
                />

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <BlockNumberSelect
                        setLotteryBlockNumber={setLotteryBlockNumber}
                        lotteryBlockNumber={lotteryBlockNumber}
                        currentBlock={currentBlock}
                    />
                    <Periods periods={periods} setPeriods={setPeriods} />
                    <Multiple multiple={multiple} setMultiple={setMultiple} />
                </div>

                {/* Inline summary stats */}
                <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-3">
                    <StatCard
                        label="Sum count"
                        value={amount(sumTotalCount(), true)}
                        sub={`${sumCount(numberList).toString()} balls × ${periods} periods × ${multiple} multiple`}
                    />
                    <StatCard
                        label="Sum price"
                        value={isEth ? eth(sumTotalPrice()) : usd(sumTotalPrice(), true)}
                        sub={`${sumTotalCount().toString()} × ${getPricePerCount()} per count`}
                    />
                    <StatCard
                        label="DAO reward"
                        value={gldc(daoReward)}
                    />
                </div>

                {/* Draw schedule */}
                {periods > 0 && lotteryBlockNumber > 0 && (
                    <details className="mt-4 group">
                        <summary className="cursor-pointer text-xs uppercase tracking-wider text-fg-muted hover:text-fg select-none">
                            <span className="group-open:hidden">Show draw schedule ▾</span>
                            <span className="hidden group-open:inline">Hide draw schedule ▴</span>
                        </summary>
                        <TotalShow
                            lotteryBlockNumber={lotteryBlockNumber}
                            periods={periods}
                            currentBlock={currentBlock}
                            isEth={isEth}
                        />
                    </details>
                )}
            </Section>

            {/* ============ STEP 03 · pay & confirm ============ */}
            <Section>
                <StepHeader index={3} title="Pay & confirm" />
                <PayCoin
                    payCoin={payCoin}
                    setPayCoin={setPayCoin}
                    setCurrentBlock={setCurrentBlock}
                    isEth={isEth}
                    setIsEth={setIsEth}
                />

                <div className="mt-5 flex flex-col gap-3">
                    <Channel channel={channel} setChannel={setChannel} />
                    <Issue
                        numberList={numberList}
                        setNumberList={setNumberList}
                        multiple={multiple}
                        periods={periods}
                        lotteryBlockNumber={lotteryBlockNumber}
                        payCoin={payCoin}
                        setPayCoin={setPayCoin}
                        setCurrentBlock={setCurrentBlock}
                        channel={channel}
                        isEth={isEth}
                    />
                </div>
            </Section>
        </div>
    );
}
