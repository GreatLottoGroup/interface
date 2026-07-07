'use client';

import { useState, useEffect, useRef, useContext, Children, cloneElement, isValidElement } from 'react'
import { useTranslations } from 'next-intl'
import { useAccount } from 'wagmi'

import { formatAmount, parseAmount } from '@/launch/hooks/globalVars'
import useAddress from '@/launch/hooks/address'
import useCoin from '@/launch/hooks/coin'
import useGreatLottoCoin from '@/launch/hooks/contracts/GreatLottoCoin'

import Card from '@/launch/components/card'
import WriteBtn from '@/launch/components/writeBtn'
import CoinPicker from '@/launch/components/coinPicker'
import { glc } from '@/launch/components/coinShow'
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext'
import { cn } from '@/lib/cn'

// Single-track GLC (ETH/GLETH coin track removed from the lottery).
export default function MyCoinBase({ children }) {
    const t = useTranslations('Mine.coinBase');

    const { address: accountAddress } = useAccount();
    const { GreatCoinContractAddress, CoinList } = useAddress();
    const setGlobalToast = useContext(SetGlobalToastContext);

    const [coinBalance, setCoinBalance] = useState(0);
    const [withdrawCoinBalances, setWithdrawCoinBalances] = useState({});
    const [withdrawCoinName, setWithdrawCoinName] = useState('');

    const { getBalance } = useCoin();
    const withdrawAmountEl = useRef(null);

    const coinAddr = GreatCoinContractAddress;
    const coinList = Object.keys(CoinList);
    const title = t('title');

    const { withdraw, isLoading, isPending } = useGreatLottoCoin(coinAddr);

    const refreshBalances = async () => {
        const bal = await getBalance(null, coinAddr);
        setCoinBalance(bal);

        const cList = {};
        for (const coin of coinList) {
            if (coin !== 'GLC') {
                cList[coin] = await getBalance(coinAddr, CoinList[coin].address);
            }
        }
        setWithdrawCoinBalances(cList);
    };

    const withdrawableCoins = Object.keys(withdrawCoinBalances);

    const withdrawExecute = async () => {
        const withdrawAmount = withdrawAmountEl.current.value;
        const withdrawCoinAddr = CoinList[withdrawCoinName]?.address;
        const withdrawCoinBalance = withdrawCoinBalances[withdrawCoinName];

        if (!withdrawAmount || withdrawAmount < 0 || !withdrawCoinAddr) {
            setGlobalToast({ status: 'error', subTitle: t('toastSubject'), message: t('errInvalidValue') });
            return false;
        }
        if (parseAmount(withdrawAmount) > coinBalance) {
            setGlobalToast({ status: 'error', subTitle: t('toastSubject'), message: t('errInsufficientAccount') });
            return false;
        }
        if (Number(withdrawAmount) > Number(formatAmount(withdrawCoinBalance, CoinList[withdrawCoinName].decimals))) {
            setGlobalToast({ status: 'error', subTitle: t('toastSubject'), message: t('errInsufficientBase') });
            return false;
        }

        const tx = await withdraw(withdrawCoinAddr, withdrawAmount);
        if (tx) {
            await refreshBalances();
            withdrawAmountEl.current.value = '';
            setWithdrawCoinName('');
        }
    };

    useEffect(() => {
        refreshBalances();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountAddress]);

    const formatSubLabel = (name) =>
        `${formatAmount(withdrawCoinBalances[name], CoinList[name]?.decimals || 18)}`;

    return (
        <Card title={title} reload={refreshBalances}>
            <div className="flex flex-col gap-4">
                <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs uppercase tracking-wider text-fg-muted">{t('balance')}</span>
                    <span data-testid="mycoin-balance">{glc(coinBalance)}</span>
                </div>

                <div className="flex flex-col gap-2">
                    <span className="text-xs uppercase tracking-wider text-fg-muted">{t('withdrawToBase')}</span>
                    <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2">
                        <input
                            ref={withdrawAmountEl}
                            type="number"
                            placeholder={t('amount')}
                            className={cn(
                                'h-10 min-w-0 px-3 rounded-md text-sm font-mono',
                                'border border-border-subtle bg-bg-overlay text-fg',
                                'placeholder:text-fg-muted',
                                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan'
                            )}
                        />
                        <CoinPicker
                            value={withdrawCoinName}
                            options={withdrawableCoins}
                            onChange={setWithdrawCoinName}
                            getSubLabel={formatSubLabel}
                            placeholder={t('selectCoin')}
                            sheetTitle={t('withdrawToCoin')}
                        />
                        <WriteBtn
                            action={withdrawExecute}
                            isLoading={isLoading || isPending}
                            variant="secondary"
                            size="md"
                            className="whitespace-nowrap w-full sm:w-auto"
                        >
                            {t('withdraw')}
                        </WriteBtn>
                    </div>
                </div>

                {Children.map(children, (child) => {
                    if (isValidElement(child)) {
                        return cloneElement(child, { setCoinBalance });
                    }
                })}
            </div>
        </Card>
    );
}
