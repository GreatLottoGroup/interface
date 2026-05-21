'use client';

import { useState, useEffect, useRef, useContext } from 'react'

import useAddress from '@/launch/hooks/address'
import useEstimateCost from '@/launch/hooks/estimateCost'
import useEtherscan from '@/launch/hooks/etherscan'
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext'

import Card from '@/launch/components/card'
import WriteBtn from '@/launch/components/writeBtn'
import Metric, { MetricList } from '@/launch/components/metric'
import { amount, gwei, usd, rate } from '@/launch/components/coinShow'
import { cn } from '@/lib/cn'

const inputCls = cn(
    'h-10 px-3 rounded-md text-sm font-mono min-w-0',
    'border border-border-subtle bg-bg-overlay text-fg',
    'placeholder:text-fg-muted',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan'
);

const sectionTitleCls = 'text-[0.78rem] font-semibold uppercase tracking-[0.18em] text-fg leading-none mt-4 mb-2';

export default function RewardManagement() {

    const [greatLottoRewardPrice,             setGreatLottoRewardPrice]             = useState(0);
    const [greatLottoGasGap,                  setGreatLottoGasGap]                  = useState(0);
    const [daoBenefitPoolRewardPrice,         setDaoBenefitPoolRewardPrice]         = useState(0);
    const [daoBenefitPoolGasGap,              setDaoBenefitPoolGasGap]              = useState(0);
    const [investmentBenefitPoolRewardPrice,  setInvestmentBenefitPoolRewardPrice]  = useState(0);
    const [investmentBenefitPoolGasGap,       setInvestmentBenefitPoolGasGap]       = useState(0);

    const [gasPrice, setGasPrice] = useState(0);
    const [ethPrice, setEthPrice] = useState(0);

    const greatLottoPriceEl  = useRef(null);
    const greatLottoGasGapEl = useRef(null);
    const daoPriceEl         = useRef(null);
    const daoGasGapEl        = useRef(null);
    const investmentPriceEl  = useRef(null);
    const investmentGasGapEl = useRef(null);

    const setGlobalToast = useContext(SetGlobalToastContext);

    const {
        getGasPrice, getExecutorGasGap, getExecutorRewardPrice,
        changeExecutorGasGap, changeExecutorRewardPrice,
        isLoading, isPending,
    } = useEstimateCost();

    const { GreatLottoContractAddress, DaoBenefitPoolContractAddress, InvestmentBenefitPoolContractAddress } = useAddress();
    const { getEthPrice } = useEtherscan();

    const initData = async () => {
        setGreatLottoRewardPrice(await getExecutorRewardPrice(GreatLottoContractAddress));
        setDaoBenefitPoolRewardPrice(await getExecutorRewardPrice(DaoBenefitPoolContractAddress));
        setInvestmentBenefitPoolRewardPrice(await getExecutorRewardPrice(InvestmentBenefitPoolContractAddress));

        setGreatLottoGasGap(await getExecutorGasGap(GreatLottoContractAddress));
        setDaoBenefitPoolGasGap(await getExecutorGasGap(DaoBenefitPoolContractAddress));
        setInvestmentBenefitPoolGasGap(await getExecutorGasGap(InvestmentBenefitPoolContractAddress));

        setGasPrice(await getGasPrice());
        setEthPrice((await getEthPrice())?.ethusd);
    };

    const getPriceGap = (rewardPrice) => {
        rewardPrice = Number(rewardPrice);
        const _ethPrice = Number(ethPrice);
        if (_ethPrice > 0) return ((rewardPrice - _ethPrice) / _ethPrice * 100).toFixed(2);
        return 0;
    };

    const changeExecutorExecute = async (func, addr, el) => {
        let amt = el.current.value;
        amt = BigInt(parseInt(Number(amt)));
        if (amt <= 0n) {
            setGlobalToast({ status: 'error', subTitle: 'change', message: 'Please enter the correct value' });
            return;
        }
        const tx = await func(addr, amt);
        if (tx) {
            el.current.value = '';
            initData();
        }
    };

    useEffect(() => {
        initData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const ParamRow = ({ label, value, valueExtra, placeholder, elRef, onChange }) => (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 items-start py-1.5">
            <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs uppercase tracking-wider text-fg-muted shrink-0">{label}</span>
                <span>{value}</span>
                {valueExtra}
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <input ref={elRef} type="number" placeholder={placeholder} className={inputCls} />
                <WriteBtn action={onChange} isLoading={isLoading || isPending} variant="secondary" size="md" className="whitespace-nowrap">
                    Change
                </WriteBtn>
            </div>
        </div>
    );

    return (
        <Card title="Reward Key Parameters" reload={initData}>
            <div className="flex flex-col">
                <MetricList>
                    <Metric label="Gas Price">{gwei(gasPrice)}</Metric>
                    <Metric label="Eth Price">{usd(ethPrice, true)}</Metric>
                </MetricList>

                <h4 className={sectionTitleCls}>Executor Reward Price</h4>
                <div className="flex flex-col">
                    <ParamRow
                        label="GreatLotto"
                        value={amount(greatLottoRewardPrice, true)}
                        valueExtra={<span className="text-xs">{rate(getPriceGap(greatLottoRewardPrice))}</span>}
                        placeholder="Reward Price..."
                        elRef={greatLottoPriceEl}
                        onChange={() => changeExecutorExecute(changeExecutorRewardPrice, GreatLottoContractAddress, greatLottoPriceEl)}
                    />
                    <ParamRow
                        label="DaoBenefitPool"
                        value={amount(daoBenefitPoolRewardPrice, true)}
                        valueExtra={<span className="text-xs">{rate(getPriceGap(daoBenefitPoolRewardPrice))}</span>}
                        placeholder="Reward Price..."
                        elRef={daoPriceEl}
                        onChange={() => changeExecutorExecute(changeExecutorRewardPrice, DaoBenefitPoolContractAddress, daoPriceEl)}
                    />
                    <ParamRow
                        label="In.BenefitPool"
                        value={amount(investmentBenefitPoolRewardPrice, true)}
                        valueExtra={<span className="text-xs">{rate(getPriceGap(investmentBenefitPoolRewardPrice))}</span>}
                        placeholder="Reward Price..."
                        elRef={investmentPriceEl}
                        onChange={() => changeExecutorExecute(changeExecutorRewardPrice, InvestmentBenefitPoolContractAddress, investmentPriceEl)}
                    />
                </div>

                <h4 className={sectionTitleCls}>Executor Gas Gap</h4>
                <div className="flex flex-col">
                    <ParamRow
                        label="GreatLotto"
                        value={amount(greatLottoGasGap, true)}
                        placeholder="Gas Gap..."
                        elRef={greatLottoGasGapEl}
                        onChange={() => changeExecutorExecute(changeExecutorGasGap, GreatLottoContractAddress, greatLottoGasGapEl)}
                    />
                    <ParamRow
                        label="DaoBenefitPool"
                        value={amount(daoBenefitPoolGasGap, true)}
                        placeholder="Gas Gap..."
                        elRef={daoGasGapEl}
                        onChange={() => changeExecutorExecute(changeExecutorGasGap, DaoBenefitPoolContractAddress, daoGasGapEl)}
                    />
                    <ParamRow
                        label="In.BenefitPool"
                        value={amount(investmentBenefitPoolGasGap, true)}
                        placeholder="Gas Gap..."
                        elRef={investmentGasGapEl}
                        onChange={() => changeExecutorExecute(changeExecutorGasGap, InvestmentBenefitPoolContractAddress, investmentGasGapEl)}
                    />
                </div>
            </div>
        </Card>
    );
}
