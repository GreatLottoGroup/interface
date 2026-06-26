'use client';

import { useState, useEffect, useRef } from 'react'
import { isAddress } from 'viem'
import { useTranslations } from 'next-intl'

import useSalesVault from '@/launch/hooks/contracts/SalesVault'
import { parseAmount, formatAmount } from '@/launch/hooks/globalVars'

import Card from '@/launch/components/card'
import WriteBtn from '@/launch/components/writeBtn'
import Metric, { MetricList } from '@/launch/components/metric'
import { cn } from '@/lib/cn'

const inputCls = cn(
    'h-10 px-3 rounded-md text-sm font-mono min-w-0',
    'border border-border-subtle bg-bg-overlay text-fg',
    'placeholder:text-fg-muted',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan'
);

export default function VaultM() {

    const t = useTranslations('Management.vault');
    const vault = useSalesVault();

    const sharesEl = useRef(null);
    const receiverEl = useRef(null);

    const [totalSupply, setTotalSupply] = useState(null);
    const [totalAssets, setTotalAssets] = useState(null);

    const refresh = async () => {
        try { setTotalSupply(await vault.totalSupply()); } catch { setTotalSupply(null); }
        try { setTotalAssets(await vault.totalAssets()); } catch { setTotalAssets(null); }
    };

    const adminMintExecute = async () => {
        const shares = parseAmount(sharesEl.current.value);
        const receiver = receiverEl.current.value;
        if (shares > 0n && isAddress(receiver)) {
            const tx = await vault.adminMint(shares, receiver);
            if (tx) {
                sharesEl.current.value = '';
                receiverEl.current.value = '';
                refresh();
            }
        }
    };

    useEffect(() => {
        refresh();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <Card title={t('title')} reload={refresh}>
            <div className="flex flex-col gap-4">
                <MetricList>
                    <Metric label={t('totalShares')}>
                        <span className="font-mono text-sm">{totalSupply != null ? formatAmount(totalSupply) : '—'}</span>
                    </Metric>
                    <Metric label={t('totalAssets')}>
                        <span className="font-mono text-sm">{totalAssets != null ? formatAmount(totalAssets) : '—'}</span>
                    </Metric>
                </MetricList>
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] gap-2">
                    <input ref={receiverEl} type="text" placeholder={t('receiverPlaceholder')} className={inputCls} />
                    <input ref={sharesEl} type="number" min="0" step="any" placeholder={t('sharesPlaceholder')} className={inputCls} />
                    <WriteBtn action={adminMintExecute} isLoading={vault.isLoading || vault.isPending} variant="primary" size="md" className="whitespace-nowrap">
                        {t('adminMint')}
                    </WriteBtn>
                </div>
            </div>
        </Card>
    );
}
