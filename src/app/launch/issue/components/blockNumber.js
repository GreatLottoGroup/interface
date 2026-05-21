'use client';

import { useEffect, useMemo } from 'react'
import { useConfig } from 'wagmi'
import { getBlockNumber } from '@wagmi/core'

import { dateFormatLocal } from '@/launch/hooks/dateFormat'
import { IssueInterval, getBlockTime } from '@/launch/hooks/globalVars'
import Select from '@/components/ui/select'

export default function BlockNumberSelect({ setLotteryBlockNumber, lotteryBlockNumber, currentBlock }) {

    const config = useConfig();

    const getFirstCycleNumber = (curBlockNumber, offset) => {
        offset = offset || 2n;
        return (curBlockNumber / IssueInterval + offset) * IssueInterval;
    };

    const options = useMemo(() => {
        if (!currentBlock?.number) return [];
        const firstNumber = getFirstCycleNumber(currentBlock.number);
        const opts = [];
        for (let i = 0; i < 100; i++) {
            const bn = firstNumber + BigInt(i) * IssueInterval;
            opts.push({
                value: bn.toString(),
                label: bn.toString(),
                sublabel: dateFormatLocal(getBlockTime(bn, currentBlock)),
            });
        }
        return opts;
    }, [currentBlock]);

    useEffect(() => {
        (async () => {
            const curBlockNumber = await getBlockNumber(config);
            setLotteryBlockNumber(getFirstCycleNumber(curBlockNumber));
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentBlock]);

    return (
        <div className="flex flex-col gap-1.5">
            <span className="text-xs uppercase tracking-wider text-fg-muted">Lottery Block</span>
            <Select
                value={lotteryBlockNumber?.toString() || ''}
                options={options}
                onChange={(v) => setLotteryBlockNumber(BigInt(v))}
                sheetTitle="Select lottery block"
            />
        </div>
    );
}
