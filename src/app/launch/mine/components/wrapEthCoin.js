'use client';

import { useState, useEffect, useRef, useContext } from 'react'
import { useAccount, useConfig } from 'wagmi'
import { getBalance } from '@wagmi/core'

import { parseAmount } from '@/launch/hooks/globalVars'
import useAddress from '@/launch/hooks/address'
import useGreatLottoEth from '@/launch/hooks/contracts/GreatLottoEth'

import WriteBtn from '@/launch/components/writeBtn'
import { eth } from '@/launch/components/coinShow'
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext'
import { cn } from '@/lib/cn'

const inputCls = cn(
    'h-10 px-3 rounded-md text-sm font-mono',
    'border border-border-subtle bg-bg-overlay text-fg',
    'placeholder:text-fg-muted',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan'
);

function WrapRow({ label, balanceLabel, balance, amountRef, onSubmit, isLoading, btnText }) {
    return (
        <div className="flex flex-col gap-2 pt-4 border-t border-white/[0.04] first:pt-0 first:border-t-0">
            <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs uppercase tracking-wider text-fg-muted">{label}</span>
                <span className="text-xs text-fg-muted">·</span>
                <span className="text-xs text-fg-secondary">{balanceLabel}</span>
                <span>{eth(balance)}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
                <input
                    ref={amountRef}
                    type="number"
                    placeholder="Amount"
                    className={inputCls}
                />
                <WriteBtn
                    action={onSubmit}
                    isLoading={isLoading}
                    variant="secondary"
                    size="md"
                >
                    {btnText}
                </WriteBtn>
            </div>
        </div>
    );
}

export default function WrapEthCoin({ setCoinBalance }) {

    const { address: accountAddress } = useAccount();
    const config = useConfig();
    const { GreatEthContractAddress } = useAddress();
    const setGlobalToast = useContext(SetGlobalToastContext);

    const [ethBalance, setEthBalance] = useState(0);
    const [ethPool, setEthPool] = useState(0);

    const { wrap, unwrap, getBalance: getCoinBalance, isLoading, isPending } = useGreatLottoEth();

    const wrapAmountEl = useRef(null);
    const unwrapAmountEl = useRef(null);

    const refreshEthPool = async () => {
        const balance = await getBalance(config, { address: GreatEthContractAddress });
        setEthPool(balance?.value);
    };

    const refreshEthBalance = async () => {
        const balance = await getBalance(config, { address: accountAddress });
        setEthBalance(balance?.value);
    };

    const wrapExecute = async () => {
        let amt = wrapAmountEl.current.value || 0;
        if (!amt || amt < 0) {
            setGlobalToast({ status: 'error', subTitle: 'wrap', message: 'Please enter the correct value' });
            return false;
        }
        amt = parseAmount(amt);
        if (amt > ethBalance) {
            setGlobalToast({ status: 'error', subTitle: 'wrap', message: 'Has insufficient Eth balance' });
            return false;
        }
        const tx = await wrap(amt);
        if (tx) {
            await refreshEthBalance();
            await refreshEthPool();
            setCoinBalance(await getCoinBalance());
            wrapAmountEl.current.value = '';
        }
    };

    const unwrapExecute = async () => {
        let amt = unwrapAmountEl.current.value || 0;
        if (!amt || amt < 0) {
            setGlobalToast({ status: 'error', subTitle: 'unwrapAmount', message: 'Please enter the correct value' });
            return false;
        }
        amt = parseAmount(amt);
        const coinBalance = await getCoinBalance();
        if (amt > coinBalance) {
            setGlobalToast({ status: 'error', subTitle: 'unwrapAmount', message: 'Account has insufficient balance' });
            return false;
        }
        if (amt > ethPool) {
            setGlobalToast({ status: 'error', subTitle: 'wrap', message: 'ETH Pool Has insufficient balance' });
            return false;
        }
        const tx = await unwrap(amt);
        if (tx) {
            await refreshEthBalance();
            await refreshEthPool();
            setCoinBalance(await getCoinBalance());
            unwrapAmountEl.current.value = '';
        }
    };

    useEffect(() => {
        refreshEthBalance();
        refreshEthPool();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountAddress]);

    return (
        <div className="flex flex-col gap-4">
            <WrapRow
                label="Wrap"
                balanceLabel="ETH balance"
                balance={ethBalance}
                amountRef={wrapAmountEl}
                onSubmit={wrapExecute}
                isLoading={isLoading || isPending}
                btnText="Wrap from ETH"
            />
            <WrapRow
                label="Unwrap"
                balanceLabel="ETH pool"
                balance={ethPool}
                amountRef={unwrapAmountEl}
                onSubmit={unwrapExecute}
                isLoading={isLoading || isPending}
                btnText="Unwrap to ETH"
            />
        </div>
    );
}
