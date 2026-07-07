'use client';

import { useState, useEffect, useRef, useContext } from 'react';
import { useTranslations } from 'next-intl';
import { useAccount } from 'wagmi';

import useAddress from '@/launch/hooks/address';
import useCoin from '@/launch/hooks/coin';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';

import Card from '@/launch/components/card';
import Metric, { MetricList } from '@/launch/components/metric';
import { coinShow } from '@/launch/components/coinShow';
import MyCoinBase from '@/launch/components/myCoinBase';

function BalanceRow({ name, balance }) {
    // `balance` is a RAW wei bigint from getBalance. coinShow(coinName, value) with isFormat
    // OMITTED scales it by the coin's decimals (formatAmount). Passing isFormat=true means "value
    // is ALREADY in human units" → coinShow skips decimals and renders raw wei as a JS number →
    // Number(1e25).toFixed(2) === "1e+25" (the bug this row used to show for GLC).
    return (
        <Metric label={name}>
            <span
                data-testid={`wallet-balance-${name}`}
                className="font-mono text-sm tabular-nums text-fg"
            >
                {coinShow(name, balance)}
            </span>
        </Metric>
    );
}

export default function MinePage() {
    const t = useTranslations('Mine.walletBalances');
    const { address: accountAddress, isConnected } = useAccount();
    const { CoinList, addressPackage } = useAddress();
    const { getBalance } = useCoin();
    const setGlobalToast = useContext(SetGlobalToastContext);

    const [walletBalances, setWalletBalances] = useState({});
    const mountedRef = useRef(true);

    const tokenNames = Object.keys(CoinList).filter((n) => CoinList[n].address);

    const refresh = async () => {
        if (!isConnected || !accountAddress) return;
        try {
            const next = {};
            for (const name of tokenNames) {
                next[name] = await getBalance(accountAddress, CoinList[name].address);
            }
            if (!mountedRef.current) return;
            setWalletBalances(next);
        } catch (e) {
            if (!mountedRef.current) return;
            setGlobalToast({ status: 'error', subTitle: 'balance', message: String(e?.message ?? e) });
        }
    };

    useEffect(() => {
        mountedRef.current = true;
        refresh();
        return () => { mountedRef.current = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountAddress, isConnected, addressPackage]);

    return (
        <div className="py-2 grid gap-5 md:grid-cols-2">
            <Card title={t('title')} reload={refresh}>
                {tokenNames.length === 0 ? (
                    <div className="py-4 text-sm text-fg-muted">
                        {t('noTokens')}
                    </div>
                ) : (
                    <MetricList>
                        {tokenNames.map((name) => (
                            <BalanceRow
                                key={name}
                                name={name}
                                balance={walletBalances[name]}
                            />
                        ))}
                    </MetricList>
                )}
            </Card>

            <MyCoinBase />
        </div>
    );
}
