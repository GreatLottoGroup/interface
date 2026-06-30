'use client';

import { useContext, useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useAccount } from 'wagmi'

import useCoin from '@/launch/hooks/coin'
import useAddress from '@/launch/hooks/address'
import { parseAmount } from '@/launch/hooks/globalVars'
import { coinShow } from '@/launch/components/coinShow'
import CoinPicker from '@/launch/components/coinPicker'
import WriteBtn from '@/launch/components/writeBtn'
import { checkboxBase } from '@/launch/components/inputStyles'
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext'

export function usePayCoin(payCoin, setPayCoin) {
    const t = useTranslations('Lottery.buyTicket.pay');
    const { getAllowance, increaseAllowance, getBalance, error, isLoading, isSuccess, isPending, isConfirm } = useCoin();
    const { getApproveSpender } = useAddress();
    const setGlobalToast = useContext(SetGlobalToastContext);

    // `fresh:true` → bypass the 60s read cache (design D6). Required after an approve tx, where
    // the allowance/balance re-read gates the spend: a stale value would mis-gate the decision.
    const updatePayCoin = async (t, { fresh = false } = {}) => {
        let allowance, balance;
        const newPayCoin = { ...payCoin };
        if (!t || t === 'allowance') {
            allowance = await getAllowance(getApproveSpender(payCoin.name), payCoin.address, { fresh });
            newPayCoin.allowance = allowance;
        }
        if (!t || t === 'balance') {
            balance = await getBalance(null, payCoin.address, { fresh });
            newPayCoin.balance = balance;
        }
        setPayCoin(newPayCoin);
        return [balance, allowance];
    };

    /**
     * Run a payment action, handling allowance / permit / increaseAllowance up front.
     *
     * `payAmount` is interpreted as HUMAN units by default (e.g., `100` means $100,
     * `parseAmount` converts to token units). Pass `{ asUnits: true }` when the
     * caller has already converted to on-chain units (e.g., `card.price * qty`
     * which is already in token decimals). The lottery flow uses HUMAN units to
     * stay consistent with the existing `quoteTicket` return shape; the
     * scratchcard flow uses UNITS because card prices are stored as units on-chain.
     */
    const payExecute = async (payAction, payPermitAction, payAmount, options = {}) => {
        if (!options.asUnits) {
            payAmount = parseAmount(payAmount, payCoin.decimals);
        } else if (typeof payAmount !== 'bigint') {
            // Caller said "asUnits" but passed a number / string — coerce defensively.
            payAmount = BigInt(payAmount ?? 0);
        }

        if (payCoin.balance < payAmount) {
            setGlobalToast({ status: 'error', subTitle: t('toastSubject'), message: t('balanceNotEnough') });
            return false;
        }

        let txPay;
        if (payCoin.allowance >= payAmount) {
            txPay = await payAction(payCoin, payAmount);
        } else if (payCoin.isPermit) {
            txPay = await payPermitAction(payCoin, payAmount);
        } else {
            const val = payCoin.balance;
            const tx = await increaseAllowance(getApproveSpender(payCoin.name), val, payCoin.address);
            if (!tx) return false;
            // D6: re-read fresh — the gate below depends on the post-approve allowance.
            const [, _a] = await updatePayCoin('allowance', { fresh: true });
            if (_a < payAmount) {
                setGlobalToast({ status: 'error', subTitle: t('toastSubject'), message: t('allowanceNotEnough') });
                return false;
            }
            txPay = await payAction(payCoin, payAmount);
        }

        // Fresh re-read after a spend (D6): the buy decremented balance/allowance on the ERC20
        // coin contract, but the buy's write-success invalidation only clears the
        // ScratchCard/GreatLotto/PrizePool contract prefix — never the coin address. Without
        // {fresh:true} this would show the pre-spend balance for up to the 60s cache window.
        if (txPay) await updatePayCoin(undefined, { fresh: true });
        return txPay;
    };

    return { updatePayCoin, payExecute, error, isLoading, isSuccess, isPending, isConfirm };
}

export function PayCoin({ payCoin, setPayCoin, setCurrentBlock }) {
    const t = useTranslations('Lottery.buyTicket.pay');
    const { address: accountAddress } = useAccount();

    const { getAllowance, increaseAllowance, getBalance, isLoading, isPending } = useCoin();
    const { getApproveSpender, CoinList } = useAddress();

    const [coinList, setCoinList] = useState([]);
    const [isSelectLoading, setIsSelectLoading] = useState(false);

    const refreshCoinList = () => setCoinList(Object.keys(CoinList));

    const changeCoin = async (coin) => {
        setIsSelectLoading(true);
        try {
            if (!coin) {
                setPayCoin({});
                return;
            }
            const coinData = { ...CoinList[coin], name: coin };
            coinData.allowance = await getAllowance(getApproveSpender(coin), coinData.address);
            coinData.balance   = await getBalance(null, coinData.address);
            setPayCoin(coinData);
        } finally {
            setIsSelectLoading(false);
        }
    };

    const increaseCoinAllowance = async () => {
        const val = payCoin.balance;
        const approveSpender = getApproveSpender(payCoin.name);
        const tx = await increaseAllowance(approveSpender, val, payCoin.address);
        if (tx) {
            // D6: fresh re-read right after approve — must reflect the new on-chain allowance.
            const newCoin = { ...payCoin, allowance: await getAllowance(approveSpender, payCoin.address, { fresh: true }) };
            setPayCoin(newCoin);
            setCurrentBlock();
        }
    };

    useEffect(() => {
        refreshCoinList();
        setPayCoin({});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountAddress]);

    const allowanceDisplay = (payCoin?.allowance > payCoin?.balance) ? payCoin?.balance : payCoin?.allowance;
    const showIncreaseBtn = payCoin?.name && (payCoin?.allowance < payCoin?.balance) && !payCoin?.isPermit;
    const canTogglePermit = payCoin?.isPermit && (payCoin?.allowance < payCoin?.balance);

    return (
        <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Coin select */}
                <div className="flex flex-col gap-1.5">
                    <span className="text-xs uppercase tracking-wider text-fg-muted">{t('payWith')}</span>
                    <CoinPicker
                        value={payCoin.name || ''}
                        options={coinList}
                        onChange={changeCoin}
                        isLoading={isSelectLoading}
                        sheetTitle={t('selectPayCoin')}
                    />

                    {canTogglePermit && (
                        <label className="mt-2 inline-flex items-center gap-2 cursor-pointer text-sm text-fg-secondary select-none">
                            <input
                                type="checkbox"
                                checked={payCoin?.isPermit || false}
                                onChange={(e) => setPayCoin({ ...payCoin, isPermit: e.target.checked })}
                                className={checkboxBase}
                            />
                            <span>{t('usePermit')}</span>
                        </label>
                    )}
                </div>

                {/* Balance / Allowance */}
                <div className="flex flex-col gap-2">
                    {payCoin?.name ? (
                        <>
                            <div className="flex items-center gap-2">
                                <span className="text-xs uppercase tracking-wider text-fg-muted w-20 shrink-0">{t('balance')}</span>
                                <span className="truncate">{coinShow(payCoin.name, payCoin.balance, null, payCoin.address)}</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-xs uppercase tracking-wider text-fg-muted w-20 shrink-0">{t('allowance')}</span>
                                <span className="truncate">{coinShow(payCoin.name, allowanceDisplay, null, payCoin.address)}</span>
                            </div>
                            {showIncreaseBtn && (
                                <WriteBtn
                                    action={increaseCoinAllowance}
                                    isLoading={isLoading || isPending}
                                    variant="secondary"
                                    size="sm"
                                    className="self-start mt-1"
                                >
                                    {t('increaseAllowance')}
                                </WriteBtn>
                            )}
                        </>
                    ) : (
                        <span className="text-sm text-fg-muted">{t('selectCoinHint')}</span>
                    )}
                </div>
            </div>
        </div>
    );
}
