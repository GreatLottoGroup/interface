'use client';

import { useState, useEffect, useCallback } from 'react'
import { useTranslations } from 'next-intl'

import useAddress from '@/launch/hooks/address'
import useScratchCardPrizePool from '@/launch/hooks/contracts/ScratchCardPrizePool'

import Card from '@/launch/components/card'
import { GreatCoinDecimals, formatAmount } from '@/launch/hooks/globalVars'

const fmt = (v) => `${formatAmount(v ?? 0n, GreatCoinDecimals)} GLC`;

// 管理员视角：全平台刮刮卡奖池的全局统计（只读）。经独立 ScratchCard PrizePool 的
// totalPrizePool / totalBonusWon / totalPrizeFunded / totalPrizeRefunded 四个 getter 展示
// 总当前奖池、总发放奖金、总奖池、总奖池退还（均 wei / GLC）。
export default function ScratchcardStats() {

    const t = useTranslations('Management.scratchcardStats');

    const [stats, setStats] = useState(null);

    const { ScratchCardPrizePoolContractAddress } = useAddress();
    const { totalPrizePool, totalBonusWon, totalPrizeFunded, totalPrizeRefunded } = useScratchCardPrizePool();

    const load = useCallback(async () => {
        if (!ScratchCardPrizePoolContractAddress) return;
        const [current, won, funded, refunded] = await Promise.all([
            totalPrizePool(),
            totalBonusWon(),
            totalPrizeFunded(),
            totalPrizeRefunded(),
        ]);
        setStats({ current, won, funded, refunded });
    }, [ScratchCardPrizePoolContractAddress, totalPrizePool, totalBonusWon, totalPrizeFunded, totalPrizeRefunded]);

    useEffect(() => { load(); /* eslint-disable-next-line */ }, [ScratchCardPrizePoolContractAddress]);

    return (
        <Card title={t('title')} reload={load}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-md border border-border-subtle bg-white/[0.02] p-3">
                    <div className="text-xs text-fg-muted">{t('totalCurrentPool')}</div>
                    <div data-testid="scratch-total-current-pool" className="font-mono text-sm mt-1">{fmt(stats?.current)}</div>
                </div>
                <div className="rounded-md border border-border-subtle bg-white/[0.02] p-3">
                    <div className="text-xs text-fg-muted">{t('totalPaidPrize')}</div>
                    <div data-testid="scratch-total-paid-prize" className="font-mono text-sm mt-1">{fmt(stats?.won)}</div>
                </div>
                <div className="rounded-md border border-border-subtle bg-white/[0.02] p-3">
                    <div className="text-xs text-fg-muted">{t('totalFunded')}</div>
                    <div data-testid="scratch-total-funded" className="font-mono text-sm mt-1 text-fg-secondary">{fmt(stats?.funded)}</div>
                </div>
                <div className="rounded-md border border-border-subtle bg-white/[0.02] p-3">
                    <div className="text-xs text-fg-muted">{t('totalRefunded')}</div>
                    <div data-testid="scratch-total-refunded" className="font-mono text-sm mt-1 text-fg-secondary">{fmt(stats?.refunded)}</div>
                </div>
            </div>
        </Card>
    );
}
