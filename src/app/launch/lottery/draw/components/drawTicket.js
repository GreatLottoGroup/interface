'use client';

import { useState, useEffect } from 'react'
import { Sparkles } from 'lucide-react'

import useCoin from '@/launch/hooks/coin'
import useAddress from '@/launch/hooks/address'
import useGreatLotto from '@/launch/hooks/contracts/GreatLotto'
import usePrizePool from '@/launch/hooks/contracts/PrizePool'
import useEstimateCost from '@/launch/hooks/estimateCost'
import { useTargetBlock } from '@/launch/hooks/targetBlock'

import Card from '@/launch/components/card'
import WriteBtn from '@/launch/components/writeBtn'
import List from '@/launch/components/list'
import Metric, { MetricList } from '@/launch/components/metric'
import { DrawGroupBalls } from '@/launch/components/balls'
import { glc, usd, gleth, eth, amount, rate } from '@/launch/components/coinShow'
import { cn } from '@/lib/cn'

export default function DrawTicket({ setCurrentBlock }) {

    const [drawReward, setDrawReward] = useState(0);
    const [drawCost,   setDrawCost]   = useState(0);
    const [gasCost,    setGasCost]    = useState(0);
    const [isEthReward, setIsEthReward] = useState(false);

    const [drawList, setDrawList] = useState([]);
    const [isDrawListLoading, setIsDrawListLoading] = useState(false);

    const [executeBlocks, setExecuteBlocks] = useState([]);

    const { checkDraw, draw, getDrawReward, getDrawCost, isLoading, isPending } = useGreatLotto();
    const { getRollupBalance } = usePrizePool();
    const { getBlockListByStatusFromServer } = useTargetBlock();
    const { getBalance } = useCoin();
    const { PrizePoolContractAddress, GuaranteePoolContractAddress, GreatEthContractAddress } = useAddress();
    const { getRewardGap } = useEstimateCost();

    const getRewardInfo = async (drawBlock) => {
        let _isEthReward = false;
        const deepBalance = await getBalance(PrizePoolContractAddress, GreatEthContractAddress)
                          + await getBalance(GuaranteePoolContractAddress, GreatEthContractAddress);

        const isEthDraw = drawBlock.awardByEth.normalAwardSumAmount > 0n
                       || drawBlock.awardByEth.topBonusMultiples > 0n;
        const isNoDraw  = drawBlock.award.normalAwardSumAmount === 0n
                       && drawBlock.award.topBonusMultiples === 0n
                       && !isEthDraw;

        if ((isEthDraw || isNoDraw) && deepBalance > 0n) _isEthReward = true;

        const [reward]                  = await getDrawReward(drawBlock.blockNumber, _isEthReward);
        const [cost,   , _gasCost]      = await getDrawCost(drawBlock.blockNumber, _isEthReward);

        setDrawReward(reward);
        setDrawCost(cost);
        setGasCost(_gasCost);
        setIsEthReward(_isEthReward);
    };

    const getDrawList = async (_executeBlocks) => {
        const drawList = [];
        const { result } = await getBlockListByStatusFromServer('drawSoon', _executeBlocks || executeBlocks);

        if (result.length > 0) {
            let rollupBalance    = await getRollupBalance(false);
            let rollupBalanceEth = await getRollupBalance(true);

            for (const r of result) {
                const block = r.blockNumber;
                const info = await checkDraw(block);

                rollupBalance    += BigInt(r.blockBalance)    - info.award.normalAwardSumAmount;
                rollupBalanceEth += BigInt(r.blockBalanceEth) - info.awardByEth.normalAwardSumAmount;

                drawList.push({
                    blockNumber: block,
                    drawNumber: info.drawNumber,
                    award: {
                        blockBalance: BigInt(r.blockBalance),
                        rollupBalance,
                        normalAwardSumAmount: info.award.normalAwardSumAmount,
                        topBonusMultiples:    info.award.topBonusMultiples,
                    },
                    awardByEth: {
                        blockBalance: BigInt(r.blockBalanceEth),
                        rollupBalance: rollupBalanceEth,
                        normalAwardSumAmount: info.awardByEth.normalAwardSumAmount,
                        topBonusMultiples:    info.awardByEth.topBonusMultiples,
                    },
                });

                if (info.award.topBonusMultiples > 0)      rollupBalance    = 0n;
                if (info.awardByEth.topBonusMultiples > 0) rollupBalanceEth = 0n;
            }

            await getRewardInfo(drawList[0]);
        }

        setDrawList(drawList);
    };

    const drawExecute = async () => {
        const { result } = await getBlockListByStatusFromServer('drawSoon', executeBlocks);
        const drawNumber = result[0]?.blockNumber;
        if (!drawNumber) return;

        const [tx, status] = await draw(drawNumber, gasCost);
        if (tx) {
            const _executeBlocks = status === 'success' ? [drawNumber] : [];
            setExecuteBlocks(_executeBlocks);
            await initDrawList(_executeBlocks);
            setCurrentBlock();
        }
    };

    const initDrawList = async (_executeBlocks) => {
        setIsDrawListLoading(true);
        try {
            await getDrawList(_executeBlocks);
        } finally {
            setIsDrawListLoading(false);
        }
    };

    useEffect(() => {
        initDrawList();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <Card title="Draw Tickets" reload={initDrawList}>
            <List list={drawList} isLoading={isDrawListLoading}>
                <div className="flex flex-col gap-3">
                    {drawList.map((b, index) => (
                        <div
                            key={index}
                            className={cn(
                                'rounded-md border border-border-subtle bg-white/[0.02]',
                                'p-3 md:p-4 flex flex-col gap-3'
                            )}
                        >
                            <div className="flex items-center justify-between gap-3 flex-wrap">
                                <div className="flex flex-col gap-0.5">
                                    <span className="text-xs uppercase tracking-wider text-fg-muted">Draw Block</span>
                                    <span className="font-mono text-sm">{amount(b.blockNumber, true)}</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-0.5">
                                    <DrawGroupBalls drawNumbers={b.drawNumber} />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div className="rounded-md bg-[rgba(10,14,26,0.4)] border border-white/[0.04] p-3">
                                    <div className="text-xs uppercase tracking-wider text-fg-muted mb-2">Standard Coin</div>
                                    <MetricList>
                                        <Metric label="Sum">{glc(b.award.normalAwardSumAmount)}</Metric>
                                        <Metric label="Block Pool">{glc(b.award.blockBalance || 0)}</Metric>
                                        <Metric label="Top Count">{amount(b.award.topBonusMultiples || 0, true)}</Metric>
                                        <Metric label="Top Pool">{glc(b.award.rollupBalance)}</Metric>
                                    </MetricList>
                                </div>
                                <div className="rounded-md bg-[rgba(10,14,26,0.4)] border border-white/[0.04] p-3">
                                    <div className="text-xs uppercase tracking-wider text-fg-muted mb-2">Eth Coin</div>
                                    <MetricList>
                                        <Metric label="Sum">{gleth(b.awardByEth.normalAwardSumAmount)}</Metric>
                                        <Metric label="Block Pool">{gleth(b.awardByEth.blockBalance || 0)}</Metric>
                                        <Metric label="Top Count">{amount(b.awardByEth.topBonusMultiples || 0, true)}</Metric>
                                        <Metric label="Top Pool">{gleth(b.awardByEth.rollupBalance)}</Metric>
                                    </MetricList>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

                <div className="mt-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3 pt-4 border-t border-white/[0.04]">
                    <div className="flex flex-col gap-1 text-sm">
                        <div className="flex items-center gap-2">
                            <span className="text-xs uppercase tracking-wider text-fg-muted w-24">Cost ≈</span>
                            <span>{isEthReward ? eth(drawCost) : usd(drawCost)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-xs uppercase tracking-wider text-fg-muted w-24">Reward ≈</span>
                            <span>{isEthReward ? gleth(drawReward) : glc(drawReward)}</span>
                            <span className="text-xs">{rate('+ ' + getRewardGap(drawReward, drawCost))}</span>
                        </div>
                    </div>
                    <WriteBtn
                        action={drawExecute}
                        isLoading={isLoading || isPending}
                        variant="primary"
                        size="lg"
                        className="w-full md:w-auto md:min-w-[200px]"
                    >
                        <Sparkles size={16} />
                        <span>Draw</span>
                    </WriteBtn>
                </div>
            </List>
        </Card>
    );
}
