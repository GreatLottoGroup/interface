'use client';

import { useState, useEffect } from 'react'

import useCoin from '@/launch/hooks/coin'
import usePrizePool from '@/launch/hooks/contracts/PrizePool'
import useAddress from '@/launch/hooks/address'
import Card from '@/launch/components/card'
import Metric, { MetricList } from '@/launch/components/metric'
import { usd, eth } from '@/launch/components/coinShow'

export default function PrizePool({ isEth }) {

    const { getBalance } = useCoin();
    const { getRollupBalance } = usePrizePool();

    const [prizePoolBalance,     setPrizePoolBalance]     = useState(0);
    const [guaranteePoolBalance, setGuaranteePoolBalance] = useState(0);
    const [rollupPoolBalance,    setRollupPoolBalance]    = useState(0);

    const {
        PrizePoolContractAddress,
        GreatCoinContractAddress,
        GreatEthContractAddress,
        GuaranteePoolContractAddress,
    } = useAddress();

    const coinAddr = isEth ? GreatEthContractAddress : GreatCoinContractAddress;

    const initInfo = async () => {
        setPrizePoolBalance(await getBalance(PrizePoolContractAddress, coinAddr));
        setGuaranteePoolBalance(await getBalance(GuaranteePoolContractAddress, coinAddr));
        setRollupPoolBalance(await getRollupBalance(isEth));
    };

    useEffect(() => {
        initInfo();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const fmt = (v) => isEth ? eth(v) : usd(v);

    return (
        <Card title={'Prize Pool · ' + (isEth ? 'Eth' : 'Standard')} reload={initInfo}>
            <MetricList>
                <Metric label="Prize Pool">{fmt(prizePoolBalance)}</Metric>
                <Metric label="Guarantee Pool">{fmt(guaranteePoolBalance)}</Metric>
                <Metric label="Rollup Pool">{fmt(rollupPoolBalance)}</Metric>
            </MetricList>
        </Card>
    );
}
