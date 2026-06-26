'use client';
import { useState, useEffect } from 'react';
import { useAccount } from 'wagmi';
import { useTranslations } from 'next-intl';
import useSalesVault from '@/launch/hooks/contracts/SalesVault';
import Card from '@/launch/components/card';
import Metric, { MetricList } from '@/launch/components/metric';
import { formatAmount } from '@/launch/hooks/globalVars';

export default function VaultOverview() {
    const { address } = useAccount();
    const t = useTranslations('Vault.overview');
    const { sharesOf, totalSupply, totalAssets, convertToAssets } = useSalesVault();
    const [data, setData] = useState({ myShares: 0n, myAssets: 0n, supply: 0n, assets: 0n });

    const load = async () => {
        const [myShares, supply, assets] = await Promise.all([
            address ? sharesOf(address) : 0n, totalSupply(), totalAssets(),
        ]);
        const myAssets = address && myShares > 0n ? await convertToAssets(myShares) : 0n;
        return { myShares, myAssets, supply, assets };
    };

    useEffect(() => {
        let alive = true;
        (async () => {
            const next = await load();
            if (alive) setData(next);
        })();
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [address]);

    const reload = async () => {
        const next = await load();
        setData(next);
    };

    return (
        <Card title={t('title')} reload={reload}>
            <MetricList>
                <Metric label={t('totalAssets')}><span className="font-mono">{formatAmount(data.assets, 18)}</span></Metric>
                <Metric label={t('totalShares')}><span className="font-mono">{formatAmount(data.supply, 18)}</span></Metric>
                <Metric label={t('myShares')}><span className="font-mono">{formatAmount(data.myShares, 18)}</span></Metric>
                <Metric label={t('myValue')}><span className="font-mono">{formatAmount(data.myAssets, 18)}</span></Metric>
            </MetricList>
        </Card>
    );
}
