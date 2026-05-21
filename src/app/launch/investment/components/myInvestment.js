'use client';

import { useState, useEffect } from 'react'
import { useAccount } from 'wagmi'

import useAddress from '@/launch/hooks/address'
import useInvestmentCoinBase from '@/launch/hooks/contracts/base/InvestmentCoinBase'

import Card from '@/launch/components/card'
import Metric, { MetricList } from '@/launch/components/metric'
import { glic, glieth, rate } from '@/launch/components/coinShow'

export default function MyInvestmentCoin({ isEth, children }) {

    const { address: accountAddress } = useAccount();
    const { InvestmentCoinContractAddress, InvestmentEthContractAddress } = useAddress();
    const coinAddr = isEth ? InvestmentEthContractAddress : InvestmentCoinContractAddress;

    const [coinBalance, setCoinBalance] = useState(0);
    const [benefitRate, setBenefitRate] = useState(0);

    const { getBenefitRate, getBalance } = useInvestmentCoinBase(coinAddr);

    const initData = async () => {
        setCoinBalance(await getBalance());
        setBenefitRate(await getBenefitRate());
    };

    useEffect(() => {
        initData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountAddress]);

    return (
        <Card title={'My Investment ' + (isEth ? 'Eth Coin' : 'Coin')} reload={initData}>
            <MetricList>
                <Metric label="Balance">
                    {isEth ? glieth(coinBalance) : glic(coinBalance)}
                </Metric>
                <Metric label="Benefit Rate">
                    {benefitRate ? rate(Number(benefitRate) / 10 ** 8) : (
                        <span className="text-sm text-fg-muted">No Benefit</span>
                    )}
                </Metric>
            </MetricList>
            {children && <div className="mt-3">{children}</div>}
        </Card>
    );
}
