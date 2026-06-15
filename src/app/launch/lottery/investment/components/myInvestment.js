'use client';

import { useState, useEffect } from 'react'
import { useAccount } from 'wagmi'

import useAddress from '@/launch/hooks/address'
import useInvestmentCoinBase from '@/launch/hooks/contracts/base/InvestmentCoinBase'

import Card from '@/launch/components/card'
import Metric, { MetricList } from '@/launch/components/metric'
import { glic, rate } from '@/launch/components/coinShow'

// Single-track GLC investment — the ETH investment vault has been removed.
export default function MyInvestmentCoin({ children }) {

    const { address: accountAddress } = useAccount();
    const { InvestmentCoinContractAddress } = useAddress();
    const coinAddr = InvestmentCoinContractAddress;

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
        <Card title="My Investment Coin" reload={initData}>
            <MetricList>
                <Metric label="Balance">
                    {glic(coinBalance)}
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
