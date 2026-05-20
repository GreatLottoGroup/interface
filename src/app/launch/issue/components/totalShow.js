'use client';

import { useState, useEffect } from 'react'

import { dateFormatLocal, dateFormatUTC } from '@/launch/hooks/dateFormat'
import { PerBlockTime, IssueInterval } from '@/launch/hooks/globalVars'
import usePrizePool from '@/launch/hooks/contracts/PrizePool'
import { glc, amount, gleth } from '@/launch/components/coinShow'
import { cn } from '@/lib/cn'

export default function TotalShow({ lotteryBlockNumber, periods, currentBlock, isEth }) {

    const { getBlockBalance } = usePrizePool();
    const [blockNumbers, setBlockNumbers] = useState([]);
    const [blockBalance, setBlockBalance] = useState([]);

    const getLotteryBlockTime = (n) => {
        if (n && currentBlock?.number) {
            return Number((n - currentBlock.number) * PerBlockTime + currentBlock.timestamp) * 1000;
        }
        return 0;
    };

    const initInfo = async () => {
        if (!lotteryBlockNumber) return;
        const numbers = [];
        const balances = [];
        for (let i = 0; i < periods; i++) {
            const num = lotteryBlockNumber + BigInt(i) * IssueInterval;
            const balance = await getBlockBalance(num, isEth);
            numbers.push(num);
            balances.push(balance);
        }
        setBlockNumbers(numbers);
        setBlockBalance(balances);
    };

    useEffect(() => {
        initInfo();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lotteryBlockNumber, periods]);

    if (blockNumbers.length === 0) return null;

    return (
        <div className="overflow-x-auto -mx-1 mt-2">
            <table className="w-full text-sm">
                <thead>
                    <tr className="border-b border-border-subtle">
                        <th className="text-left font-medium text-fg-muted text-xs uppercase tracking-wider px-2 py-2">Block</th>
                        <th className="text-left font-medium text-fg-muted text-xs uppercase tracking-wider px-2 py-2">Pool</th>
                        <th className="text-left font-medium text-fg-muted text-xs uppercase tracking-wider px-2 py-2 hidden sm:table-cell">Local</th>
                        <th className="text-left font-medium text-fg-muted text-xs uppercase tracking-wider px-2 py-2 hidden md:table-cell">UTC</th>
                    </tr>
                </thead>
                <tbody>
                    {blockNumbers.map((item, index) => (
                        <tr
                            key={index}
                            className={cn(
                                'border-b border-border-subtle/50 last:border-b-0',
                                'hover:bg-bg-overlay'
                            )}
                        >
                            <td className="px-2 py-2 font-mono">{amount(item, true)}</td>
                            <td className="px-2 py-2">
                                {isEth ? gleth(blockBalance[index]) : glc(blockBalance[index])}
                            </td>
                            <td className="px-2 py-2 text-fg-secondary text-xs hidden sm:table-cell">
                                {currentBlock?.number && dateFormatLocal(getLotteryBlockTime(item))}
                            </td>
                            <td className="px-2 py-2 text-fg-secondary text-xs hidden md:table-cell">
                                {currentBlock?.number && dateFormatUTC(getLotteryBlockTime(item))}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
