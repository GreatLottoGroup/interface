'use client';

import { useContext, useState, useEffect } from 'react';
import { useAccount, useConfig } from 'wagmi'

import useCoin from '@/launch/hooks/coin'
import useAddress from '@/launch/hooks/address'
import { parseAmount, getCoinListByIsEth } from '@/launch/hooks/globalVars'
import { coinShow } from '@/launch/components/coinShow'
import CoinPicker from '@/launch/components/coinPicker'
import WriteBtn from '@/launch/components/writeBtn'
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext'
import usdtABI from '@/abi/usdt_abi.json'
import { cn } from '@/lib/cn'

const usdtIncreaseAllowance = (abi, val, chainId, allowance) => {
    // 旧 Ethereum mainnet Tether 的 approve() 不返回 bool；hardhat fork 主网时会命中此 quirk，需用 usdtABI 兜底。
    // Arbitrum / Base 的 USDT 是标准 ERC20，沿用传入的 abi。
    if (chainId === 31337) abi = usdtABI;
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
        const _isEth = getIsEthCoin(payCoin.address);
        if (!_isEth && !options.asUnits) {
            payAmount = parseAmount(payAmount, payCoin.decimals);
        } else if (typeof payAmount !== 'bigint') {
            // Caller said "asUnits" but passed a number / string — coerce defensively.
            payAmount = BigInt(payAmount ?? 0);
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
            {/* Stable / ETH tab — matches Header nav style */}
            {setIsEth && (
                <div className="inline-flex items-center gap-1 self-start">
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
                                    'px-3.5 py-2 rounded-md text-sm transition-all',
                                    active
                                        ? 'text-fg bg-bg-overlay shadow-[inset_0_0_0_1px_var(--border-subtle)]'
                                        : 'text-fg-secondary hover:text-fg hover:bg-bg-overlay'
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
                    <CoinPicker
                        value={payCoin.name || ''}
                        options={coinList}
                        onChange={changeCoin}
                        isLoading={isSelectLoading}
                        sheetTitle="Select pay coin"
                    />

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
