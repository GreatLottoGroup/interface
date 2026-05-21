'use client';

import { useState, useEffect, useRef, useContext } from 'react'
import { useAccount } from 'wagmi'

import { InvestmentMinRedeemShares, parseAmount } from '@/launch/hooks/globalVars'
import usePrizePool from '@/launch/hooks/contracts/PrizePool'
import useInvestmentCoinBase from '@/launch/hooks/contracts/base/InvestmentCoinBase'
import useAddress from '@/launch/hooks/address'

import Card from '@/launch/components/card'
import WriteBtn from '@/launch/components/writeBtn'
import Metric, { MetricList } from '@/launch/components/metric'
import { glic, usd, glieth, eth } from '@/launch/components/coinShow'
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext'
import { cn } from '@/lib/cn'

const inputCls = cn(
    'h-10 px-3 rounded-md text-sm font-mono min-w-0',
    'border border-border-subtle bg-bg-overlay text-fg',
    'placeholder:text-fg-muted',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan'
);

export default function Redeem({ isEth, setCurrentBlock }) {

    const { address: accountAddress } = useAccount();
    const setGlobalToast = useContext(SetGlobalToastContext);

    const {
        InvestmentCoinContractAddress,
        InvestmentEthContractAddress,
        GreatCoinContractAddress,
        GreatEthContractAddress,
    } = useAddress();
    const coinAddr = isEth ? InvestmentEthContractAddress : InvestmentCoinContractAddress;

    const [valueByAssets, setValueByAssets] = useState(0);
    const [valueByShare,  setValueByShare]  = useState(0);
    const [maxAssets,     setMaxAssets]     = useState(0);
    const [maxShares,     setMaxShares]     = useState(0);

    const [withdrawAssets, setWithdrawAssets] = useState(0);
    const [redeemShares,   setRedeemShares]   = useState(0);

    const redeemAmountEl = useRef(null);

    const { investmentRedeem, isLoading, isPending } = usePrizePool();
    const { maxRedeem, maxWithdraw, previewRedeem, previewWithdraw, totalSupply } = useInvestmentCoinBase(coinAddr);

    const initData = async () => {
        const total = await totalSupply();
        setMaxAssets(await maxWithdraw());
        setMaxShares(await maxRedeem());
        if (total > 0) {
            setValueByAssets(await previewWithdraw(1));
            setValueByShare(await previewRedeem(1));
        }
    };

    const updateRedeemAssets = async (value) => {
        if (!value || value <= 0) {
            if (redeemAmountEl.current) redeemAmountEl.current.value = '';
            setWithdrawAssets(0);
            setRedeemShares(0);
            return;
        }
        if (value > Number(maxShares)) {
            value = Number(maxShares);
            redeemAmountEl.current.value = value;
        }
        setRedeemShares(value);
        setWithdrawAssets(await previewRedeem(value));
    };

    const redeemExecute = async () => {
        const coin = isEth ? GreatEthContractAddress : GreatCoinContractAddress;
        let redeemTx;
        if (redeemShares >= InvestmentMinRedeemShares && redeemShares <= Number(maxShares)) {
            redeemTx = await investmentRedeem(coin, parseAmount(redeemShares));
        } else {
            setGlobalToast({ status: 'error', subTitle: 'redeem', message: 'Please enter the correct value' });
        }

        if (redeemTx) {
            updateRedeemAssets();
            setCurrentBlock();
            initData();
        }
    };

    useEffect(() => {
        initData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountAddress]);

    const fmtAssets = (v) => isEth ? eth(v, true) : usd(v, true);
    const fmtShares = (v) => isEth ? glieth(v, true) : glic(v, true);
    const denomShares = isEth ? 'GLIETH' : 'GLIC';
    const denomAssets = isEth ? 'ETH' : 'USD';

    return (
        <Card title={'Redeem · ' + (isEth ? 'Eth Coin' : 'Standard Coin')} reload={initData}>
            <div className="flex flex-col gap-4">
                <MetricList>
                    <Metric label="Max Redeem">
                        <span className="font-mono text-sm">
                            {fmtShares(maxShares)} <span className="text-fg-muted mx-1">/</span> {fmtAssets(maxAssets)}
                        </span>
                    </Metric>
                    <Metric label="Redeem Value">
                        <span className="font-mono text-sm flex flex-col items-end gap-0.5">
                            <span>{fmtShares(valueByAssets)} <span className="text-fg-muted">per {denomAssets}</span></span>
                            <span>{fmtAssets(valueByShare)} <span className="text-fg-muted">per {denomShares}</span></span>
                        </span>
                    </Metric>
                </MetricList>

                <div className="flex flex-col gap-2">
                    <span className="text-xs uppercase tracking-wider text-fg-muted">Shares to redeem</span>
                    <input
                        ref={redeemAmountEl}
                        type="number"
                        placeholder="Shares"
                        className={inputCls}
                        onChange={(e) => updateRedeemAssets(e.target.value)}
                    />
                    <WriteBtn
                        action={redeemExecute}
                        isLoading={isLoading || isPending}
                        variant="primary"
                        size="lg"
                        className="w-full md:w-auto md:self-end md:min-w-[220px]"
                    >
                        Redeem ({redeemShares})
                    </WriteBtn>
                </div>

                <div className="text-sm text-fg-secondary">
                    Assets: <span className="font-mono">{withdrawAssets}</span>
                    <span className="text-fg-muted"> × 90% = </span>
                    <span className="font-mono">{fmtAssets(Number(withdrawAssets) * 0.9)}</span>
                </div>
            </div>
        </Card>
    );
}
