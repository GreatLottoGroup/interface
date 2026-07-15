'use client';

import { useContext, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useAccount, useChainId, useConfig } from 'wagmi'
import { ArrowRight, Sparkles, ShoppingCart } from 'lucide-react';

import useGreatLotto from '@/launch/hooks/contracts/GreatLotto'
import useAddress from '@/launch/hooks/address'
import { usePayCoin } from '@/launch/components/payCoin'
import { sumCount } from './ball';
import WriteBtn from '@/launch/components/writeBtn'
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext'
import { addPending } from '@/launch/lib/pendingDraws'
import { persistPendingFromReceipt } from '@/launch/lib/drawReceipt'
import { LOTTERY_PREFIX } from '../../lib/pending'

import GreatLottoABI from '@/abi/GreatLotto.json'

/**
 * Issue a ticket, optionally requesting an immediate Pyth draw in the same tx.
 *  - drawImmediately: issueTicketAndDraw(IssueParam, userRandom) [+ entropy fee]
 *  - else:            issueTicket(IssueParam)
 * Stablecoin-only (USDT/USDC/GLC); no target-block / periods.
 */
export default function Issue({
    numberList,
    setNumberList,
    multiple,
    payCoin,
    setPayCoin,
    channelId,
    drawImmediately,
}) {
    const t = useTranslations('Lottery.buyTicket.issue')
    const router = useRouter()
    const config = useConfig()
    const { address: accountAddress } = useAccount()
    const chainId = useChainId()
    const { entropyProvider } = useAddress()

    const {
        quoteTicket,
        issueTicket,
        issueTicketWithSign,
        issueTicketAndDraw,
        issueTicketAndDrawWithSign,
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

    const checkData = () => {
        if (numberList.length < 1) return t('errPickOne');
        if (multiple > 100 || multiple < 1) return t('errMultipleRange');
        if (!payCoin?.name || !payCoin?.address) return t('errSelectCoin');
        return null;
    };

    const issueTicketExecute = async () => {
        setActionLoading(true);
        try {
            const checkErr = checkData();
            if (checkErr) {
                setGlobalToast({ status: 'error', subTitle: t('subjectIssue'), message: checkErr });
                return;
            }

            const [totalCount, totalPrize] = await quoteTicket(numberList, multiple);
            if (sumCount(numberList) !== totalCount) {
                setGlobalToast({ status: 'error', subTitle: t('subjectIssue'), message: t('errCountMismatch', { count: String(totalCount) }) });
                return;
            }

            const issueParam = {
                numbers: numberList,
                multiple,
                token: payCoin.address,
                channelId, // BigInt from useChannelAttribution (0n = no channel); validated upstream
                deadline: 0n, // hook backfills via getDeadline
            };

            if (drawImmediately) {
                // Omit fee → issueTicketAndDraw reads a FRESH entropy quote at submit (design D6).
                const result = await payExecute(
                    () => issueTicketAndDraw(issueParam),
                    // permit path: sign for the WEI amount payExecute passes (parseAmount of the
                    // whole totalPrize), NOT the whole totalPrize — the contract permits
                    // getAmount(amount) wei, so a whole-token value → ERC2612InvalidSigner.
                    (pc, amtWei) => issueTicketAndDrawWithSign(issueParam, amtWei),
                    totalPrize,
                );
                const tx = Array.isArray(result) ? result[0] : result;
                const status = Array.isArray(result) ? result[1] : null;
                const meta = Array.isArray(result) ? result[2] : null;
                if (tx && status === 'success') {
                    // Track the pending draw so /mine can watch it through to fulfilment.
                    await persistPendingFromReceipt({
                        config,
                        txHash: tx,
                        abi: GreatLottoABI, eventName: 'LottoDrawRequested',
                        addPending: (entry) => addPending(LOTTERY_PREFIX, chainId, accountAddress, entry),
                        kind: 'issueAndDraw',
                        userRandomNumber: meta?.userRandomNumber, entropyProvider,
                        paidFeeWei: meta?.value,
                        coin: { payToken: payCoin.address, decimals: payCoin.decimals, name: payCoin.name },
                    }).catch(() => {});
                    setNumberList([]);
                    setGlobalToast({ status: 'success', subTitle: t('subjectIssueAndDraw'), message: t('drawRequested') });
                    // Deep-link to the 开奖中 tab so the user lands on the in-flight draw (mirrors
                    // scratchcard buyAndDraw → ?tab=drawing); the finalize effect auto-switches to 已开奖.
                    router.push('/launch/lottery/my-tickets?tab=drawing');
                }
            } else {
                const tx = await payExecute(
                    () => issueTicket(issueParam),
                    // permit path: sign for the WEI amount (see the draw branch above).
                    (pc, amtWei) => issueTicketWithSign(issueParam, amtWei),
                    totalPrize,
                );
                if (tx) {
                    setNumberList([]);
                    setGlobalToast({ status: 'success', subTitle: t('subjectIssue'), message: t('ticketIssued') });
                    // Bought without drawing → land on the 待开奖 tab where the Draw button lives.
                    router.push('/launch/lottery/my-tickets?tab=pending');
                }
            }
        } finally {
            setActionLoading(false);
        }
    };

    const busy = actionLoading || issueIsLoading || coinIsLoading || issueIsPending || coinIsPending;

    return (
        <div className="flex justify-stretch md:justify-end">
            <WriteBtn
                action={issueTicketExecute}
                isLoading={busy}
                variant="primary"
                size="lg"
                className="w-full md:w-auto md:min-w-[240px] md:px-8"
            >
                {drawImmediately ? <Sparkles size={18} /> : <ShoppingCart size={18} />}
                <span>{drawImmediately ? t('issueAndDraw') : t('issueTicket')}</span>
                <ArrowRight size={18} />
            </WriteBtn>
        </div>
    );
}
