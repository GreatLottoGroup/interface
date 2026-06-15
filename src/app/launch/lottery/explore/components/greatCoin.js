'use client';

import { useState, useEffect, Children, cloneElement, isValidElement } from 'react'
import { useConfig } from 'wagmi'
import { getBalance } from 'wagmi/actions'

import { GreatCoinDecimals, getCoinListByIsEth } from '@/launch/hooks/globalVars'
import useAddress from '@/launch/hooks/address'
import useCoin from '@/launch/hooks/coin'
import Card from '@/launch/components/card'
import Metric, { MetricList } from '@/launch/components/metric'
import { usd, glc, eth, gleth, coinShow } from '@/launch/components/coinShow'

export default function GreatCoin({ children, isEth, title }) {

    const { GreatCoinContractAddress, GreatEthContractAddress, CoinList } = useAddress();
    const coinAddr = isEth ? GreatEthContractAddress : GreatCoinContractAddress;
    const coinList = getCoinListByIsEth(isEth, CoinList);

    const [coinTotal,             setCoinTotal]             = useState(0n);
    const [baseCoinBalance,       setBaseCoinBalance]       = useState([]);
    const [baseCoinTotalBalance,  setBaseCoinTotalBalance]  = useState(0n);
    const [ethPool,               setEthPool]               = useState(0);

    const { getBalance: getCoinBalance, totalSupply } = useCoin();
    const config = useConfig();

    const getAmountWithDecimals = (amount, decimals) =>
        amount * 10n ** BigInt(GreatCoinDecimals - decimals);

    const coinTitle = isEth ? 'GreatLotto Eth Coin' : 'GreatLotto Coin';

    const fetchEthPool = async () => {
        const balance = await getBalance(config, { address: GreatEthContractAddress });
        setEthPool(balance?.value);
    };

    const fetchCoinsData = async () => {
        const baseCoin = [];
        let baseCoinTotal = 0n;

        await Promise.all(coinList.map(async (name) => {
            if (name === 'GLC' || name === 'GLETH') {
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
        fetchEthPool();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <Card title={title ?? coinTitle} reload={fetchCoinsData}>
            <MetricList>
                <Metric label="Total Supply">
                    {isEth ? gleth(coinTotal) : glc(coinTotal)}
                </Metric>
                <Metric label="Base Total Balance">
                    {isEth ? eth(baseCoinTotalBalance + BigInt(ethPool)) : usd(baseCoinTotalBalance)}
                </Metric>
                {baseCoinBalance.map((item) => (
                    <Metric key={item.name} label={`Base ${item.name}`}>
                        {coinShow(item.name, item.balance)}
                    </Metric>
                ))}
                {isEth && (
                    <Metric label="Base ETH Pool">{eth(ethPool)}</Metric>
                )}
            </MetricList>

            {Children.map(children, (child) => {
                if (isValidElement(child)) {
                    return cloneElement(child, { coinTotal, baseCoinTotalBalance, isEth });
                }
            })}
        </Card>
    );
}
