'use client';

import { useEffect, useState } from 'react'
import { useAccount } from 'wagmi'
import { Share2 } from 'lucide-react'

import { parseAmount } from '@/launch/hooks/globalVars'
import useEstimateCost from '@/launch/hooks/estimateCost'

import Card from '@/launch/components/card'
import WriteBtn from '@/launch/components/writeBtn'
import Metric, { MetricList } from '@/launch/components/metric'
import { glc, usd, rate } from '@/launch/components/coinShow'

// Single-track GLC benefit pool — the ETH (GLETH) pool has been removed.
export default function BenefitPool({ poolBalance, setPoolBalance, useBenefitPool }) {

    const minBenefitBalance = parseAmount(10000);

    const { address: accountAddress } = useAccount();
    const {
        getExecutorReward, executeBenefit, getPoolBalance, getExecutorCost,
        isLoading, isPending,
    } = useBenefitPool();
    const { getRewardGap } = useEstimateCost();

    const [executorReward, setExecutorReward] = useState(0);
    const [executorCost,   setExecutorCost]   = useState(0);
    const [gasCost,        setGasCost]        = useState(0);

    const refreshExecutorReward = async () => {
        const [reward]              = await getExecutorReward(false);
        const [cost, , _gasCost]    = await getExecutorCost(false);
        setExecutorReward(reward);
        setExecutorCost(cost);
        setGasCost(_gasCost);
    };

    const refreshPoolBalance = async () => {
        const balance = await getPoolBalance(false);
        setPoolBalance(balance);
        if (balance >= minBenefitBalance) {
            await refreshExecutorReward();
        }
        return balance;
    };

    const executeShareBenefit = async () => {
        const tx = await executeBenefit(false, gasCost);
        if (tx) refreshPoolBalance();
    };

    useEffect(() => {
        refreshPoolBalance();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountAddress]);

    const isExecutable = poolBalance && poolBalance >= minBenefitBalance;

    return (
        <Card title="Benefit Pool · Standard Coin" reload={refreshPoolBalance}>
            <div className="flex flex-col gap-3">
                <MetricList>
                    <Metric label="Balance">
                        {glc(poolBalance)}
                    </Metric>
                    {isExecutable && (
                        <>
                            <Metric label="Executor Cost ≈">
                                {usd(executorCost)}
                            </Metric>
                            <Metric label="Executor Reward ≈">
                                <span className="inline-flex items-center gap-2">
                                    {glc(executorReward)}
                                    <span className="text-xs">{rate('+ ' + getRewardGap(executorReward, executorCost))}</span>
                                </span>
                            </Metric>
                        </>
                    )}
                </MetricList>

                {isExecutable && (
                    <WriteBtn
                        action={executeShareBenefit}
                        isLoading={isLoading || isPending}
                        variant="secondary"
                        size="md"
                        className="w-full md:w-auto md:self-end"
                    >
                        <Share2 size={14} />
                        <span>Share Benefit</span>
                    </WriteBtn>
                )}
            </div>
        </Card>
    );
}
