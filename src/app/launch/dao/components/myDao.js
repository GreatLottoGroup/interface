'use client';

import { useState, useEffect } from 'react'
import { useAccount } from 'wagmi'

import useDaoCoin from '@/launch/hooks/contracts/DaoCoin'

import Card from '@/launch/components/card'
import Metric, { MetricList } from '@/launch/components/metric'
import { gldc, rate } from '@/launch/components/coinShow'

export default function MyDaoCoin({ children }) {

    const { address: accountAddress } = useAccount();

    const [coinBalance, setCoinBalance] = useState(0);
    const [benefitRate, setBenefitRate] = useState(0);

    const { getBenefitRate, getBalance } = useDaoCoin();

    const initData = async () => {
        setCoinBalance(await getBalance());
        setBenefitRate(await getBenefitRate());
    };

    useEffect(() => {
        initData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountAddress]);

    return (
        <Card title="My Dao Coin" reload={initData}>
            <MetricList>
                <Metric label="Balance">{gldc(coinBalance)}</Metric>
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
