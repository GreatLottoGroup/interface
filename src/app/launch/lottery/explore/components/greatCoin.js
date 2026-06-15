'use client';

import { useState, useEffect, Children, cloneElement, isValidElement } from 'react'

import { GreatCoinDecimals, getCoinListByIsEth } from '@/launch/hooks/globalVars'
import useAddress from '@/launch/hooks/address'
import useCoin from '@/launch/hooks/coin'
import Card from '@/launch/components/card'
import Metric, { MetricList } from '@/launch/components/metric'
import { usd, glc, coinShow } from '@/launch/components/coinShow'

// Single-track GLC — the ETH (GLETH) coin track has been removed.
export default function GreatCoin({ children, title }) {

    const { GreatCoinContractAddress, CoinList } = useAddress();
    const coinAddr = GreatCoinContractAddress;
    const coinList = getCoinListByIsEth(false, CoinList);

    const [coinTotal,             setCoinTotal]             = useState(0n);
    const [baseCoinBalance,       setBaseCoinBalance]       = useState([]);
    const [baseCoinTotalBalance,  setBaseCoinTotalBalance]  = useState(0n);

    const { getBalance: getCoinBalance, totalSupply } = useCoin();

    const getAmountWithDecimals = (amount, decimals) =>
        amount * 10n ** BigInt(GreatCoinDecimals - decimals);

    const coinTitle = 'GreatLotto Coin';

    const fetchCoinsData = async () => {
        const baseCoin = [];
        let baseCoinTotal = 0n;

        await Promise.all(coinList.map(async (name) => {
            if (name === 'GLC') {
                const total = await totalSupply(coinAddr);
                setCoinTotal(total);
            } else {
                const balance = await getCoinBalance(coinAddr, CoinList[name].address);
                baseCoin.push({ name, balance });
                baseCoinTotal += getAmountWithDecimals(balance, CoinList[name].decimals);
            }
        }));

        setBaseCoinBalance(baseCoin);
        setBaseCoinTotalBalance(baseCoinTotal);
    };

    useEffect(() => {
        fetchCoinsData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <Card title={title ?? coinTitle} reload={fetchCoinsData}>
            <MetricList>
                <Metric label="Total Supply">
                    {glc(coinTotal)}
                </Metric>
                <Metric label="Base Total Balance">
                    {usd(baseCoinTotalBalance)}
                </Metric>
                {baseCoinBalance.map((item) => (
                    <Metric key={item.name} label={`Base ${item.name}`}>
                        {coinShow(item.name, item.balance)}
                    </Metric>
                ))}
            </MetricList>

            {Children.map(children, (child) => {
                if (isValidElement(child)) {
                    return cloneElement(child, { coinTotal, baseCoinTotalBalance });
                }
            })}
        </Card>
    );
}
