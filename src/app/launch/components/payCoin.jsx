'use client';

import { useContext, useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useAccount, useChainId } from 'wagmi'

import useCoin from '@/launch/hooks/coin'
import useAddress from '@/launch/hooks/address'
import { parseAmount } from '@/launch/hooks/globalVars'
import { coinShow } from '@/launch/components/coinShow'
import CoinPicker from '@/launch/components/coinPicker'
import WriteBtn from '@/launch/components/writeBtn'
import { txHashOf } from '@/launch/components/txResult'
import PermitToggle from '@/launch/components/permitToggle'
import { readBoolPref, USE_PERMIT_KEY } from '@/launch/lib/uiPrefs'
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext'
import { cn } from '@/lib/cn'

// Shared payment orchestration hook. Runs a payment action, handling the
// allowance / permit / increaseAllowance decision up front. `opts.getSpender`
// retargets the ERC20 approve/allowance spender per contract context (lottery →
// core PrizePool by default; scratchcard callers pass getScratchCardApproveSpender).
export function usePayCoin(payCoin, setPayCoin, opts = {}) {
    const t = useTranslations('Lottery.buyTicket.pay');
    const { getAllowance, increaseAllowance, getBalance, error, isLoading, isSuccess, isPending, isConfirm } = useCoin();
    const { getApproveSpender } = useAddress();
    // Which contract the ERC20 approve/allowance targets. Defaults to the lottery spender
    // (GLC → core PrizePool). Scratchcard pages MUST pass getScratchCardApproveSpender so the
    // approve path authorizes the SCRATCH PrizePool, not the lottery one — otherwise the approve
    // goes to the wrong pool and issue/buy reverts ERC20InsufficientAllowance. (The permit path
    // already resolves the spender inside its own hook; this fixes the plain-approve branch.)
    const getSpender = opts.getSpender || getApproveSpender;
    const setGlobalToast = useContext(SetGlobalToastContext);

    // `fresh:true` → bypass the 60s read cache (design D6). Required after an approve tx, where
    // the allowance/balance re-read gates the spend: a stale value would mis-gate the decision.
    const updatePayCoin = async (t, { fresh = false } = {}) => {
        let allowance, balance;
        const newPayCoin = { ...payCoin };
        if (!t || t === 'allowance') {
            allowance = await getAllowance(getSpender(payCoin.name), payCoin.address, { fresh });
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
        } else if (payCoin.isPermit && payPermitAction) {
            txPay = await payPermitAction(payCoin, payAmount);
        } else {
            const val = payCoin.balance;
            const tx = await increaseAllowance(getSpender(payCoin.name), val, payCoin.address);
            if (!tx) return false;
            // D6: re-read fresh — the gate below depends on the post-approve allowance.
            const [, _a] = await updatePayCoin('allowance', { fresh: true });
            if (_a < payAmount) {
                setGlobalToast({ status: 'error', subTitle: t('toastSubject'), message: t('allowanceNotEnough') });
                return false;
            }
            txPay = await payAction(payCoin, payAmount);
        }

        // Write hooks return a [txHash, status, meta?] tuple, where txHash is `undefined` when
        // the simulate/write failed (useWrite swallows the error). The actual success signal is
        // that first element, not the tuple itself — a tuple is always truthy, so gating on it
        // would report success even when nothing hit the chain. Unwrap for the truthiness checks.
        const txHash = txHashOf(txPay);

        // A tx that was mined but REVERTED on-chain still has a hash (status 'reverted'), so
        // txHash alone would report success and let `if (tx)` callers navigate on a failed buy.
        // Downgrade an explicit 'reverted' receipt to failure here — one place fixes every plain
        // `if (tx)` caller (buy / issue / deposit); draw-immediately callers that already gate on
        // status === 'success' just receive `false` and behave the same. Only 'reverted' is
        // intercepted, so a bare-hash return (no status tuple) still counts as success.
        const txStatus = Array.isArray(txPay) ? txPay[1] : undefined;
        if (txStatus === 'reverted') return false;

        // Fresh re-read after a spend (D6): the buy decremented balance/allowance on the ERC20
        // coin contract, but the buy's write-success invalidation only clears the
        // ScratchCard/GreatLotto/PrizePool contract prefix — never the coin address. Without
        // {fresh:true} this would show the pre-spend balance for up to the 60s cache window.
        if (txHash) await updatePayCoin(undefined, { fresh: true });

        // Callers that need status/meta (draw paths) still `Array.isArray(result)`-unwrap the
        // tuple; plain callers `if (tx)` — so hand back the whole result on success, but a bare
        // falsy value on failure so `if (tx)` correctly gates the success toast.
        return txHash ? txPay : false;
    };

    return { updatePayCoin, payExecute, error, isLoading, isSuccess, isPending, isConfirm };
}

/**
 * Shared "PAY WITH" panel: coin picker + balance/allowance display + permit toggle +
 * increase-allowance button. Reused by lottery buy, scratchcard mint/buy, open-position.
 *
 * Props:
 *  - payCoin / setPayCoin: the caller-owned pay-coin object (see usePayCoin).
 *  - getSpender: (coinName) => spender address for allowance read + approve. Defaults to the
 *      lottery spender (getApproveSpender); scratchcard callers pass getScratchCardApproveSpender.
 *  - options: coin-name array to offer. Defaults to all CoinList keys.
 *  - defaultCoin: coin pre-selected once a wallet is connected (default 'USDC') — every payment
 *      site opens with USDC selected. Falls back to autoSelectFirst / empty when it isn't offered.
 *      Pass null to opt out of any default selection.
 *  - autoSelectFirst: fallback when defaultCoin isn't in `options` — select the first option
 *      instead of starting empty.
 *  - showPermit: render the permit toggle (default true). Pass false where the target has no
 *      EIP-2612 entrypoint.
 */
export function PayCoin({ payCoin, setPayCoin, getSpender, options, defaultCoin = 'USDC', autoSelectFirst = false, showPermit = true }) {
    const t = useTranslations('Lottery.buyTicket.pay');
    const { address: accountAddress } = useAccount();
    const chainId = useChainId();

    const { getAllowance, increaseAllowance, getBalance, isLoading, isPending } = useCoin();
    const { getApproveSpender, CoinList } = useAddress();

    // Same spender fn the caller passes to usePayCoin — keeps the displayed allowance, the
    // increase-allowance button, and payExecute's approve all targeting the SAME contract.
    const spenderFn = getSpender || getApproveSpender;
    // Default to every configured coin; callers pass a filtered list (e.g. ScratchCardPayCoins).
    const coinList = options ?? Object.keys(CoinList);
    // Stable dep key: only re-run the reset/auto-select effect when the option SET changes
    // (chain switch / late address load), never on array-identity churn.
    const optionKey = coinList.join(',');

    const [isSelectLoading, setIsSelectLoading] = useState(false);

    const changeCoin = async (coin) => {
        setIsSelectLoading(true);
        try {
            if (!coin) {
                setPayCoin({});
                return;
            }
            const coinData = { ...CoinList[coin], name: coin };
            // Seed the permit toggle from the remembered choice, but never above the coin's own
            // capability (a non-permit coin stays false). CoinList[coin].isPermit is the capability.
            coinData.isPermit = (coinData.isPermit ?? false) && readBoolPref(USE_PERMIT_KEY, true);
            if (coinData.address && accountAddress) {
                try {
                    coinData.allowance = await getAllowance(spenderFn(coin), coinData.address);
                    coinData.balance   = await getBalance(null, coinData.address);
                } catch { /* keep name + address; balance/allowance fill on next refresh */ }
            }
            setPayCoin(coinData);
        } finally {
            setIsSelectLoading(false);
        }
    };

    const increaseCoinAllowance = async () => {
        const val = payCoin.balance;
        const approveSpender = spenderFn(payCoin.name);
        const tx = await increaseAllowance(approveSpender, val, payCoin.address);
        if (tx) {
            // D6: fresh re-read right after approve — must reflect the new on-chain allowance.
            const newCoin = { ...payCoin, allowance: await getAllowance(approveSpender, payCoin.address, { fresh: true }) };
            setPayCoin(newCoin);
        }
    };

    useEffect(() => {
        // Reset on account / chain change so a stale (wrong-chain) token address is never carried
        // over, then pre-select the default coin once a wallet is connected. Preference:
        //   1. defaultCoin (USDC) when it's offered → every payment site opens with USDC selected;
        //   2. else the first option when autoSelectFirst is set (fallback for e.g. GLC-only sets);
        //   3. else start empty and wait for a manual pick.
        const target = (defaultCoin && coinList.includes(defaultCoin))
            ? defaultCoin
            : (autoSelectFirst && coinList.length ? coinList[0] : null);
        if (target && accountAddress) {
            changeCoin(target);
        } else {
            setPayCoin({});
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountAddress, chainId, optionKey]);

    const allowanceDisplay = (payCoin?.allowance > payCoin?.balance) ? payCoin?.balance : payCoin?.allowance;
    const showIncreaseBtn = payCoin?.name && (payCoin?.allowance < payCoin?.balance) && !payCoin?.isPermit;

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

                    {/* Shared toggle: gated on the COIN's permit capability, not the toggle's own
                        value — so unchecking never hides it (the old inline toggle's bug). */}
                    {showPermit && <PermitToggle payCoin={payCoin} setPayCoin={setPayCoin} className="mt-2" />}
                </div>

                {/* Balance / Allowance */}
                <div className="flex flex-col gap-2">
                    {payCoin?.name && (
                        <>
                            {/* When permit is on (allowance row hidden) push the lone balance down on
                                PC so it lines up with the coin picker box, not the "PAY WITH" label. */}
                            <div className={cn('flex items-center gap-2', payCoin?.isPermit && 'md:mt-7')}>
                                <span className="text-xs uppercase tracking-wider text-fg-muted w-20 shrink-0">{t('balance')}</span>
                                <span className="truncate" data-testid="pay-balance">{coinShow(payCoin.name, payCoin.balance, null, payCoin.address)}</span>
                            </div>
                            {/* Permit path needs no ERC20 approve, so allowance is irrelevant —
                                hide the row when permit is on (mirrors the showIncreaseBtn guard). */}
                            {!payCoin?.isPermit && (
                                <div className="flex items-center gap-2">
                                    <span className="text-xs uppercase tracking-wider text-fg-muted w-20 shrink-0">{t('allowance')}</span>
                                    <span className="truncate" data-testid="pay-allowance">{coinShow(payCoin.name, allowanceDisplay, null, payCoin.address)}</span>
                                </div>
                            )}
                            {showIncreaseBtn && (
                                <WriteBtn
                                    action={increaseCoinAllowance}
                                    isLoading={isLoading || isPending}
                                    variant="secondary"
                                    size="sm"
                                    className="self-start mt-1"
                                    dataTestId="increase-allowance-btn"
                                >
                                    {t('increaseAllowance')}
                                </WriteBtn>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
