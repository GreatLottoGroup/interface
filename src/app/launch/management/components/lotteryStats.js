'use client';

import { useState, useEffect, useCallback } from 'react'
import { useTranslations } from 'next-intl'

import useAddress from '@/launch/hooks/address'
import usePrizePool from '@/launch/hooks/contracts/PrizePool'

import Card from '@/launch/components/card'
import { GreatCoinDecimals, formatAmount } from '@/launch/hooks/globalVars'

const fmt = (v) => `${formatAmount(v ?? 0n, GreatCoinDecimals)} GLC`;

function StatTile({ label, value, testId, sub }) {
    return (
        <div className="rounded-md border border-border-subtle bg-white/[0.02] p-3">
            <div className="text-xs text-fg-muted">{label}</div>
            <div data-testid={testId} className="font-mono text-sm mt-1">{value}</div>
            {sub && <div className="text-xs text-fg-muted mt-1 space-y-0.5">{sub}</div>}
        </div>
    );
}

// 管理员视角：GreatLotto 投资奖池的全局统计（只读）。经 PrizePool 的聚合 getter 展示
// 总当前奖池（合约池 + 总仓位池）、总发放奖金（普通 + 头奖）、总仓位初始金额、总仓位分润（均 wei / GLC）。
export default function LotteryStats() {

    const t = useTranslations('Management.lotteryStats');

    const [stats, setStats] = useState(null);

    const { PrizePoolContractAddress } = useAddress();
    const {
        getContractPool,
        getTotalPoolRemaining,
        getTotalNormalAwardWon,
        getTotalTopBonusWon,
        getTotalPrincipalAlive,
        getTotalAccruedBenefit,
    } = usePrizePool();

    const load = useCallback(async () => {
        if (!PrizePoolContractAddress) return;
        const [contractPool, positionPool, normalWon, topWon, principal, benefit] = await Promise.all([
            getContractPool(),
            getTotalPoolRemaining(),
            getTotalNormalAwardWon(),
            getTotalTopBonusWon(),
            getTotalPrincipalAlive(),
            getTotalAccruedBenefit(),
        ]);
        setStats({ contractPool, positionPool, normalWon, topWon, principal, benefit });
    }, [
        PrizePoolContractAddress,
        getContractPool, getTotalPoolRemaining,
        getTotalNormalAwardWon, getTotalTopBonusWon,
        getTotalPrincipalAlive, getTotalAccruedBenefit,
    ]);

    useEffect(() => { load(); /* eslint-disable-next-line */ }, [PrizePoolContractAddress]);

    const contractPool = stats?.contractPool ?? 0n;
    const positionPool = stats?.positionPool ?? 0n;
    const normalWon = stats?.normalWon ?? 0n;
    const topWon = stats?.topWon ?? 0n;

    return (
        <Card title={t('title')} reload={load}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <StatTile
                    label={t('totalCurrentPool')}
                    testId="lottery-total-current-pool"
                    value={fmt(contractPool + positionPool)}
                    sub={<>
                        <div>{t('contractPool')}: {fmt(contractPool)}</div>
                        <div>{t('positionPool')}: {fmt(positionPool)}</div>
                    </>}
                />
                <StatTile
                    label={t('totalPaidPrize')}
                    testId="lottery-total-paid-prize"
                    value={fmt(normalWon + topWon)}
                    sub={<>
                        <div>{t('normalPrize')}: {fmt(normalWon)}</div>
                        <div>{t('topPrize')}: {fmt(topWon)}</div>
                    </>}
                />
                <StatTile
                    label={t('totalPrincipal')}
                    testId="lottery-total-principal"
                    value={fmt(stats?.principal)}
                />
                <StatTile
                    label={t('totalBenefit')}
                    testId="lottery-total-benefit"
                    value={fmt(stats?.benefit)}
                />
            </div>
        </Card>
    );
}
