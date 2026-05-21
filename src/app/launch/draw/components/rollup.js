'use client';

import { useState, useEffect } from 'react'
import { Layers } from 'lucide-react'

import useCoin from '@/launch/hooks/coin'
import useAddress from '@/launch/hooks/address'
import useGreatLotto from '@/launch/hooks/contracts/GreatLotto'
import useEstimateCost from '@/launch/hooks/estimateCost'
import { useTargetBlock } from '@/launch/hooks/targetBlock'

import Card from '@/launch/components/card'
import WriteBtn from '@/launch/components/writeBtn'
import List from '@/launch/components/list'
import { glc, usd, gleth, eth, amount, rate } from '@/launch/components/coinShow'
import { cn } from '@/lib/cn'

export default function Rollup({ setCurrentBlock }) {

    const [rollupReward, setRollupReward] = useState(0);
    const [rollupCost,   setRollupCost]   = useState(0);
    const [gasCost,      setGasCost]      = useState(0);
    const [isEthReward,  setIsEthReward]  = useState(false);

    const [rollupBlocks, setRollupBlocks] = useState([]);
    const [isRollupBlockLoading, setIsRollupBlockLoading] = useState(false);

    const [executeBlocks, setExecuteBlocks] = useState([]);

    const { rollupCollection, getRollupReward, getRollupCost, isLoading, isPending } = useGreatLotto();
    const { getBlockListByStatusFromServer } = useTargetBlock();
    const { getBalance } = useCoin();
    const { PrizePoolContractAddress, GuaranteePoolContractAddress, GreatEthContractAddress } = useAddress();
    const { getRewardGap } = useEstimateCost();

    const getRewardInfo = async (blocks) => {
        let _isEthReward = false;
        const deepBalance = await getBalance(PrizePoolContractAddress, GreatEthContractAddress)
                          + await getBalance(GuaranteePoolContractAddress, GreatEthContractAddress);
        if (deepBalance > 0n) _isEthReward = true;

        const [reward]            = await getRollupReward(blocks, _isEthReward);
        const [cost, , _gasCost]  = await getRollupCost(blocks, _isEthReward);

        setRollupReward(reward);
        setRollupCost(cost);
        setGasCost(_gasCost);
        setIsEthReward(_isEthReward);
    };

    const getRollupBlockList = async (result, _executeBlocks) => {
        if (!result) {
            ({ result } = await getBlockListByStatusFromServer('waitingRollup', _executeBlocks || executeBlocks));
        }
        return result.map((r) => r.blockNumber);
    };

    const getRollupList = async (_executeBlocks) => {
        const { result } = await getBlockListByStatusFromServer('waitingRollup', _executeBlocks || executeBlocks);
        if (result.length > 0) {
            const blocks = await getRollupBlockList(result, _executeBlocks);
            await getRewardInfo(blocks);
        }
        setRollupBlocks([...result]);
    };

    const rollupExecute = async () => {
        const blocks = await getRollupBlockList();
        if (blocks.length === 0) return;

        const [tx, status] = await rollupCollection(blocks, gasCost);
        if (tx) {
            const _executeBlocks = status === 'success' ? blocks : [];
            setExecuteBlocks(_executeBlocks);
            await initRollupList(_executeBlocks);
            setCurrentBlock();
        }
    };

    const initRollupList = async (_executeBlocks) => {
        setIsRollupBlockLoading(true);
        try {
            await getRollupList(_executeBlocks);
        } finally {
            setIsRollupBlockLoading(false);
        }
    };

    useEffect(() => {
        initRollupList();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <Card title="Rollup Tickets" reload={getRollupList}>
            <List list={rollupBlocks} isLoading={isRollupBlockLoading}>
                <div className="overflow-x-auto -mx-1">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-border-subtle">
                                <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">Block</th>
                                <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">Block Prize</th>
                                <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">Block Eth Prize</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rollupBlocks.map((block, index) => (
                                <tr
                                    key={index}
                                    className="border-b border-white/[0.04] last:border-b-0 hover:bg-bg-overlay"
                                >
                                    <td className="px-2 py-2 font-mono">{amount(block.blockNumber, true)}</td>
                                    <td className="px-2 py-2">{glc(block.blockBalance) || 0}</td>
                                    <td className="px-2 py-2">{gleth(block.blockBalanceEth) || 0}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="mt-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3 pt-4 border-t border-white/[0.04]">
                    <div className="flex flex-col gap-1 text-sm">
                        <div className="flex items-center gap-2">
                            <span className="text-xs uppercase tracking-wider text-fg-muted w-24">Cost ≈</span>
                            <span>{isEthReward ? eth(rollupCost) : usd(rollupCost)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-xs uppercase tracking-wider text-fg-muted w-24">Reward ≈</span>
                            <span>{isEthReward ? gleth(rollupReward) : glc(rollupReward)}</span>
                            <span className="text-xs">{rate('+ ' + getRewardGap(rollupReward, rollupCost))}</span>
                        </div>
                    </div>
                    <WriteBtn
                        action={rollupExecute}
                        isLoading={isLoading || isPending}
                        variant="primary"
                        size="lg"
                        className={cn('w-full md:w-auto md:min-w-[200px]')}
                    >
                        <Layers size={16} />
                        <span>Rollup</span>
                    </WriteBtn>
                </div>
            </List>
        </Card>
    );
}
