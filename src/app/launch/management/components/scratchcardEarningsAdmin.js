'use client';

import { useState, useEffect, useCallback } from 'react'
import { useTranslations } from 'next-intl'

import useAddress from '@/launch/hooks/address'
import useScratchCardPrizePool from '@/launch/hooks/contracts/ScratchCardPrizePool'

import Card from '@/launch/components/card'
import { GreatCoinDecimals, formatAmount } from '@/launch/hooks/globalVars'

// 管理员视角：全平台创建者售卡分成总额（只读，独立模块）。经独立 ScratchCard PrizePool 的
// creatorTotalAccrued / creatorTotalWithdrawn 全局 getter，展示累计入账 / 累计已提两档（均 wei / GLC）。
export default function ScratchcardEarnings() {

    const t = useTranslations('Management.scratchcardEarnings');

    const [totals, setTotals] = useState(null);

    const { ScratchCardPrizePoolContractAddress } = useAddress();
    const { creatorTotalAccrued, creatorTotalWithdrawn } = useScratchCardPrizePool();

    const load = useCallback(async () => {
        if (!ScratchCardPrizePoolContractAddress) return;
        const [accrued, withdrawn] = await Promise.all([creatorTotalAccrued(), creatorTotalWithdrawn()]);
        setTotals({ accrued, withdrawn });
    }, [ScratchCardPrizePoolContractAddress, creatorTotalAccrued, creatorTotalWithdrawn]);

    useEffect(() => { load(); /* eslint-disable-next-line */ }, [ScratchCardPrizePoolContractAddress]);

    return (
        <Card title={t('title')} reload={load}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-md border border-border-subtle bg-white/[0.02] p-3">
                    <div className="text-xs text-fg-muted">{t('totalAccrued')}</div>
                    <div data-testid="creator-total-accrued" className="font-mono text-sm mt-1">
                        {formatAmount(totals?.accrued ?? 0n, GreatCoinDecimals)} GLC
                    </div>
                </div>
                <div className="rounded-md border border-border-subtle bg-white/[0.02] p-3">
                    <div className="text-xs text-fg-muted">{t('totalWithdrawn')}</div>
                    <div data-testid="creator-total-withdrawn" className="font-mono text-sm mt-1 text-fg-secondary">
                        {formatAmount(totals?.withdrawn ?? 0n, GreatCoinDecimals)} GLC
                    </div>
                </div>
            </div>
        </Card>
    );
}
