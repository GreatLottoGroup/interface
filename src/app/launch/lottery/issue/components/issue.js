'use client';

import { useContext, useState } from 'react';
import { useConfig } from 'wagmi'
import { getBlockNumber } from '@wagmi/core'
import { ArrowRight } from 'lucide-react';

import useGreatLotto from '@/launch/hooks/contracts/GreatLotto'
import { usePayCoin } from './payCoin'
import { sumCount } from './ball';
import WriteBtn from '@/launch/components/writeBtn'
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext'

const nearestBlockCount = 400n;

export default function Issue({
    numberList,
    setNumberList,
    multiple,
    periods,
    lotteryBlockNumber,
    payCoin,
    setPayCoin,
    setCurrentBlock,
    channel,
    isEth,
}) {

    const config = useConfig();

    const {
        quoteTicket,
        issueTicket,
        issueTicketWithSign,
        isLoading: issueIsLoading,
        isPending: issueIsPending,
    } = useGreatLotto();

    const {
        payExecute,
        isLoading: coinIsLoading,
        isPending: coinIsPending,
    } = usePayCoin(payCoin, setPayCoin);

    const setGlobalToast = useContext(SetGlobalToastContext);
    const [actionLoading, setActionLoading] = useState(false);

    const checkData = (curbn) => {
        if (numberList.length < 1) return 'Please pick at least one combination';
        if (multiple > 100 || multiple < 1 || periods > 100 || periods < 1) {
            return 'Multiple & periods are out of range';
        }
        if (lotteryBlockNumber < curbn + nearestBlockCount) {
            return 'Lottery block is too close: ' + lotteryBlockNumber.toString();
        }
        if (!payCoin?.name) return 'Please select a pay coin';
        return null;
    };

    const issueTicketExecute = async () => {
        setActionLoading(true);
        try {
            const curBlockNumber = await getBlockNumber(config);
            const checkErr = checkData(curBlockNumber);
            if (checkErr) {
                setGlobalToast({ status: 'error', subTitle: 'Issue', message: checkErr });
                return;
            }

            const [totalCount, totalPrize] = await quoteTicket(numberList, multiple, periods, isEth);
            if (sumCount(numberList) !== totalCount) {
                setGlobalToast({
                    status: 'error',
                    subTitle: 'Issue',
                    message: 'Count mismatch: ' + totalCount,
                });
                return;
            }

            const txIssue = await payExecute(
                () => issueTicket(numberList, multiple, periods, payCoin.address, lotteryBlockNumber, channel),
                () => issueTicketWithSign(numberList, multiple, periods, payCoin.address, lotteryBlockNumber, channel),
                totalPrize
            );

            if (txIssue) {
                setNumberList([]);
                setCurrentBlock();
            }
        } finally {
            setActionLoading(false);
        }
    };

    return (
        <div className="flex justify-stretch md:justify-end">
            <WriteBtn
                action={issueTicketExecute}
                isLoading={actionLoading || issueIsLoading || coinIsLoading || issueIsPending || coinIsPending}
                variant="primary"
                size="lg"
                className="w-full md:w-auto md:min-w-[240px] md:px-8"
            >
                <span>Issue Ticket</span>
                <ArrowRight size={18} />
            </WriteBtn>
        </div>
    );
}
