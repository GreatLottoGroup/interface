'use client';

import { useState, useEffect, useRef, useContext } from 'react';
import { useAccount } from 'wagmi';
import Link from 'next/link';

import useAddress from '@/launch/hooks/address';
import useCoin from '@/launch/hooks/coin';
import useDaoBenefitPool from '@/launch/hooks/contracts/DaoBenefitPool';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';

import Card from '@/launch/components/card';
import Metric, { MetricList } from '@/launch/components/metric';
import { coinShow, glc, gleth } from '@/launch/components/coinShow';
import { Button } from '@/components/ui/button';

function BalanceRow({ name, balance }) {
    // coinShow(coinName, value, isFormat=true → 内部按代币 decimals 格式化原始 bigint)
    return (
        <Metric label={name}>
            <span className="font-mono text-sm tabular-nums text-fg">
                {coinShow(name, balance, true)}
            </span>
        </Metric>
    );
}

export default function BalancePage() {
    const { address: accountAddress, isConnected } = useAccount();
    const { CoinList, addressPackage } = useAddress();
    const { getBalance } = useCoin();
    const { getPoolBalance } = useDaoBenefitPool();
    const setGlobalToast = useContext(SetGlobalToastContext);

    const [walletBalances, setWalletBalances] = useState({});
    const [daoPool, setDaoPool] = useState({ erc20: 0n, eth: 0n });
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

            if (addressPackage?.contracts?.DaoBenefitPoolContractAddress) {
                const erc20 = await getPoolBalance(false).catch(() => 0n);
                const eth = await getPoolBalance(true).catch(() => 0n);
                if (!mountedRef.current) return;
                setDaoPool({ erc20, eth });
            }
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
            <Card title="Wallet balances" reload={refresh}>
                {tokenNames.length === 0 ? (
                    <div className="py-4 text-sm text-fg-muted">
                        No tokens configured for this chain. Switch network or wait for contract deployment.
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

            <Card title="Shared pools (informational)">
                {addressPackage?.contracts?.DaoBenefitPoolContractAddress ? (
                    <MetricList>
                        <Metric label="DAO benefit pool · GLC">
                            <span className="font-mono text-sm tabular-nums text-fg">
                                {glc(daoPool.erc20, true)}
                            </span>
                        </Metric>
                        <Metric label="DAO benefit pool · GLETH">
                            <span className="font-mono text-sm tabular-nums text-fg">
                                {gleth(daoPool.eth, true)}
                            </span>
                        </Metric>
                    </MetricList>
                ) : (
                    <div className="py-4 text-sm text-fg-muted">
                        Shared pools not deployed on this chain yet.
                    </div>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                    <Link href="/launch/dao" className="inline-block">
                        <Button variant="secondary" size="sm">DAO →</Button>
                    </Link>
                    <Link href="/launch/channel" className="inline-block">
                        <Button variant="secondary" size="sm">Channel →</Button>
                    </Link>
                    <Link href="/launch/lottery/mine" className="inline-block">
                        <Button variant="secondary" size="sm">Lottery · Mine →</Button>
                    </Link>
                    <Link href="/launch/scratchcard/mine" className="inline-block">
                        <Button variant="secondary" size="sm">ScratchCard · Mine →</Button>
                    </Link>
                </div>
                <p className="mt-3 text-xs text-fg-muted">
                    Per-product earnings &amp; pending payouts live on each product&apos;s Mine page.
                </p>
            </Card>
        </div>
    );
}
