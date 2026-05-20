'use client';

import { useContext, useState, useEffect } from 'react';
import { useAccount, useConfig } from 'wagmi'
import { Loader2 } from 'lucide-react';

import useCoin from '@/launch/hooks/coin'
import useAddress from '@/launch/hooks/address'
import { parseAmount, getCoinListByIsEth } from '@/launch/hooks/globalVars'
import { coinShow, coinIcon } from '@/launch/components/coinShow'
import WriteBtn from '@/launch/components/writeBtn'
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext'
import usdtABI from '@/abi/usdt_abi.json'
import { cn } from '@/lib/cn'

const usdtIncreaseAllowance = (abi, val, chainId, allowance) => {
    if (chainId !== 11155111) abi = usdtABI;
    if (allowance > 0n) val = 0n;
    return [abi, val];
};

export function usePayCoin(payCoin, setPayCoin) {
    const { getAllowance, increaseAllowance, getBalance, error, isLoading, isSuccess, isPending, isConfirm } = useCoin();
    const { getApproveSpender, getIsEthCoin } = useAddress();
    const setGlobalToast = useContext(SetGlobalToastContext);
    const config = useConfig();
    const chainId = config.state.chainId;

    const updatePayCoin = async (t) => {
        let allowance, balance;
        const newPayCoin = { ...payCoin };
        if (!t || t === 'allowance') {
            allowance = await getAllowance(getApproveSpender(payCoin.name), payCoin.address);
            newPayCoin.allowance = allowance;
        }
        if (!t || t === 'balance') {
            balance = await getBalance(null, payCoin.address);
            newPayCoin.balance = balance;
        }
        setPayCoin(newPayCoin);
        return [balance, allowance];
    };

    const payExecute = async (payAction, payPermitAction, payAmount) => {
        const _isEth = getIsEthCoin(payCoin.address);
        if (!_isEth) {
            payAmount = parseAmount(payAmount, payCoin.decimals);
        }

        if (payCoin.balance < payAmount) {
            setGlobalToast({ status: 'error', subTitle: 'pay', message: 'balance is not enough' });
            return false;
        }

        let txPay;
        if (payCoin.allowance >= payAmount) {
            txPay = await payAction(payCoin, payAmount);
        } else if (payCoin.isPermit) {
            txPay = await payPermitAction(payCoin, payAmount);
        } else {
            let val = payCoin.balance;
            let abi;
            if (payCoin.name === 'USDT') {
                [abi, val] = usdtIncreaseAllowance(abi, val, chainId, payCoin.allowance);
            }
            const tx = await increaseAllowance(getApproveSpender(payCoin.name), val, payCoin.address, abi);
            if (!tx) return false;
            const [, _a] = await updatePayCoin('allowance');
            if (_a < payAmount) {
                setGlobalToast({ status: 'error', subTitle: 'pay', message: 'allowance is not enough, please try again' });
                return false;
            }
            txPay = await payAction(payCoin, payAmount);
        }

        if (txPay) await updatePayCoin();
        return txPay;
    };

    return { updatePayCoin, payExecute, error, isLoading, isSuccess, isPending, isConfirm };
}

export function PayCoin({ payCoin, setPayCoin, setCurrentBlock, isEth, setIsEth }) {
    const { address: accountAddress } = useAccount();
    const config = useConfig();
    const chainId = config.state.chainId;

    const { getAllowance, increaseAllowance, getBalance, isLoading, isPending } = useCoin();
    const { getApproveSpender, CoinList, getIsEthCoin } = useAddress();

    const [coinList, setCoinList] = useState([]);
    const [isSelectLoading, setIsSelectLoading] = useState(false);

    const refreshCoinList = (eth) => setCoinList(getCoinListByIsEth(eth, CoinList));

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
            if (setIsEth) setIsEth(getIsEthCoin(coinData.name));
        } finally {
            setIsSelectLoading(false);
        }
    };

    const increaseCoinAllowance = async () => {
        let val = payCoin.balance;
        let abi;
        if (payCoin.name === 'USDT') {
            [abi, val] = usdtIncreaseAllowance(abi, val, chainId, payCoin.allowance);
        }
        const approveSpender = getApproveSpender(payCoin.name);
        const tx = await increaseAllowance(approveSpender, val, payCoin.address, abi);
        if (tx) {
            const newCoin = { ...payCoin, allowance: await getAllowance(approveSpender, payCoin.address) };
            setPayCoin(newCoin);
            setCurrentBlock();
        }
    };

    useEffect(() => {
        refreshCoinList(isEth);
        setPayCoin({});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountAddress]);

    const allowanceDisplay = (payCoin?.allowance > payCoin?.balance) ? payCoin?.balance : payCoin?.allowance;
    const showIncreaseBtn = payCoin?.name && (payCoin?.allowance < payCoin?.balance) && !payCoin?.isPermit;
    const canTogglePermit = payCoin?.isPermit && (payCoin?.allowance < payCoin?.balance);

    return (
        <div className="flex flex-col gap-4">
            {/* Stable / ETH tab */}
            {setIsEth && (
                <div className="inline-flex p-1 rounded-md border border-border-subtle bg-bg-overlay self-start">
                    {[
                        { v: false, label: 'Stable Coin' },
                        { v: true,  label: 'ETH Coin' },
                    ].map(({ v, label }) => {
                        const active = isEth === v;
                        return (
                            <button
                                key={String(v)}
                                type="button"
                                onClick={() => { setIsEth(v); refreshCoinList(v); }}
                                className={cn(
                                    'h-8 px-4 rounded text-sm transition-all',
                                    active
                                        ? 'bg-bg-base text-fg shadow-[inset_0_0_0_1px_var(--border-strong)]'
                                        : 'text-fg-secondary hover:text-fg'
                                )}
                            >
                                {label}
                            </button>
                        );
                    })}
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Coin select */}
                <div className="flex flex-col gap-1.5">
                    <span className="text-xs uppercase tracking-wider text-fg-muted">Pay with</span>
                    <div className="relative">
                        <select
                            value={payCoin.name || ''}
                            onChange={(e) => changeCoin(e.target.value)}
                            disabled={isSelectLoading}
                            className={cn(
                                'w-full h-10 pl-3 pr-9 rounded-md text-sm',
                                'border border-border-subtle bg-bg-overlay text-fg',
                                'appearance-none cursor-pointer',
                                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan',
                                'disabled:opacity-60'
                            )}
                        >
                            <option value="">Select coin</option>
                            {coinList.map((name) => (
                                <option key={name} value={name}>{name}</option>
                            ))}
                        </select>
                        <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-fg-muted text-xs">
                            {isSelectLoading ? <Loader2 size={14} className="animate-spin" /> : '▾'}
                        </span>
                    </div>

                    {canTogglePermit && (
                        <label className="mt-2 inline-flex items-center gap-2 cursor-pointer text-sm text-fg-secondary select-none">
                            <input
                                type="checkbox"
                                checked={payCoin?.isPermit || false}
                                onChange={(e) => setPayCoin({ ...payCoin, isPermit: e.target.checked })}
                                className="h-4 w-4 accent-accent-cyan"
                            />
                            <span>Use Permit (no allowance tx)</span>
                        </label>
                    )}
                </div>

                {/* Balance / Allowance */}
                <div className="flex flex-col gap-2">
                    {payCoin?.name ? (
                        <>
                            <div className="flex items-center gap-2">
                                <span className="text-xs uppercase tracking-wider text-fg-muted w-20 shrink-0">Balance</span>
                                <span className="truncate">{coinShow(payCoin.name, payCoin.balance, null, payCoin.address)}</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-xs uppercase tracking-wider text-fg-muted w-20 shrink-0">Allowance</span>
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
                                    Increase Allowance
                                </WriteBtn>
                            )}
                        </>
                    ) : (
                        <span className="text-sm text-fg-muted">Select a coin to see balance & allowance.</span>
                    )}
                </div>
            </div>
        </div>
    );
}
