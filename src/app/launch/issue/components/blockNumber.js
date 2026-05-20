'use client';

import { useEffect } from 'react'
import { useConfig } from 'wagmi'
import { getBlockNumber } from '@wagmi/core'

import { dateFormatLocal } from '@/launch/hooks/dateFormat'
import { IssueInterval, getBlockTime } from '@/launch/hooks/globalVars'
import { cn } from '@/lib/cn'

export default function BlockNumberSelect({ setLotteryBlockNumber, lotteryBlockNumber, currentBlock }) {

    const config = useConfig();

    const getFirstCycleNumber = (curBlockNumber, offset) => {
        offset = offset || 2n;
        return (curBlockNumber / IssueInterval + offset) * IssueInterval;
    };

    const cycleOptions = (curBlockNumber) => {
        const firstNumber = getFirstCycleNumber(curBlockNumber);
        const opts = [];
        for (let i = 0; i < 100; i++) {
            const bn = firstNumber + BigInt(i) * IssueInterval;
            opts.push(
                <option key={bn.toString()} value={bn.toString()}>
                    {bn.toString()} · {dateFormatLocal(getBlockTime(bn, currentBlock))}
                </option>
            );
        }
        return opts;
    };

    const changeCycle = (val) => {
        setLotteryBlockNumber(BigInt(val));
    };

    useEffect(() => {
        (async () => {
            const curBlockNumber = await getBlockNumber(config);
            changeCycle(getFirstCycleNumber(curBlockNumber));
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentBlock]);

    return (
        <div className="flex flex-col gap-1.5">
            <span className="text-xs uppercase tracking-wider text-fg-muted">Lottery Block</span>
            <div className="relative">
                <select
                    onChange={(e) => changeCycle(e.target.value)}
                    value={lotteryBlockNumber?.toString() || ''}
                    className={cn(
                        'w-full h-10 pl-3 pr-9 rounded-md',
                        'border border-border-subtle bg-bg-overlay text-fg text-sm font-mono',
                        'appearance-none cursor-pointer',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan'
                    )}
                >
                    {currentBlock?.number && cycleOptions(currentBlock.number)}
                </select>
                <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-fg-muted text-xs">▾</span>
            </div>
        </div>
    );
}
