'use client';

import { useState, useContext } from 'react';
import { useTranslations } from 'next-intl';

import usePrizePool from '@/launch/hooks/contracts/PrizePool';
import useAddress from '@/launch/hooks/address';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';
import { parseAmount } from '@/launch/hooks/globalVars';
import { PayCoin, usePayCoin } from '@/launch/components/payCoin';
import { inputBase } from '@/launch/components/inputStyles';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export default function InvestmentDeposit({ onDeposited }) {
    const t = useTranslations('Investment.deposit');
    const { CoinList, getApproveSpender } = useAddress();
    const { investmentDeposit, investmentDepositWithSign } = usePrizePool();
    const setGlobalToast = useContext(SetGlobalToastContext);

    const [payCoin, setPayCoin] = useState({});
    const [input, setInput] = useState('');
    const [busy, setBusy] = useState(false);

    // Unified onto the shared payment orchestration (same allowance/permit/approve decision as
    // the lottery buy + scratchcard flows). Spender = the core PrizePool (getApproveSpender).
    const { payExecute, isLoading: coinIsLoading, isPending: coinIsPending } = usePayCoin(payCoin, setPayCoin);

    // Only coins with a resolved on-chain address can be deposited.
    const depositCoins = Object.keys(CoinList).filter((name) => !!CoinList[name].address);

    const decimals = payCoin?.decimals ?? 18;
    const tokenAddr = payCoin?.address;
    // The PrizePool entrypoints take amounts in WHOLE tokens (the contract scales by
    // 10**decimals via coin.getAmount); fractions cannot be deposited. Parse the input to a
    // clean non-negative integer ONCE (never throws on free-text like "1e3" / "1,000" / "."),
    // then derive BOTH views: `wholeAmount` for investmentDeposit, `wantAmountWei` for the ERC20
    // balance/allowance gate + the permit value (== getAmount(token, wholeAmount) on-chain).
    const wholeAmount = (() => {
        const cleaned = String(input).trim().replace(/[,\s_]/g, '');
        return /^\d+$/.test(cleaned) ? BigInt(cleaned) : 0n;
    })();
    const wantAmountWei = parseAmount(wholeAmount.toString(), decimals);

    const onDeposit = async () => {
        if (!tokenAddr || wholeAmount <= 0n || busy) return;
        setBusy(true);
        try {
            // payExecute runs the balance-gate → allowance-sufficient / permit / approve+deposit
            // decision. Whole-token vs wei split: the contract args are WHOLE tokens
            // (investmentDeposit / investmentDepositWithSign scale via getAmount), while the
            // balance/allowance gate + the permit signature use the WEI amount (wantAmountWei).
            // Deadline is backfilled inside the PrizePool hook for both paths.
            const tx = await payExecute(
                () => investmentDeposit(payCoin.address, wholeAmount),
                () => investmentDepositWithSign(payCoin.address, wholeAmount, wantAmountWei),
                wantAmountWei,
                { asUnits: true },
            );
            if (tx) {
                setGlobalToast({ status: 'success', subTitle: t('toastSubject'), message: t('toastSuccess') });
                setInput('');
                onDeposited?.();
            }
        } catch (e) {
            setGlobalToast({ status: 'error', subTitle: t('toastSubject'), message: e?.shortMessage || e?.message || String(e) });
        } finally {
            setBusy(false);
        }
    };

    const submitting = busy || coinIsLoading || coinIsPending;

    return (
        <div className="space-y-4">
            {/* Shared pay-with panel: coin select + balance/allowance + permit toggle + increase-allowance. */}
            <PayCoin
                payCoin={payCoin}
                setPayCoin={setPayCoin}
                getSpender={getApproveSpender}
                options={depositCoins}
                autoSelectFirst
                showPermit
            />

            <input
                className={cn(inputBase, 'w-full px-3 py-2')}
                placeholder={t('amountPlaceholder', { coin: payCoin?.name || t('coinFallback') })}
                value={input}
                onChange={(e) => setInput(e.target.value)}
            />

            <Button disabled={!tokenAddr || wholeAmount <= 0n || submitting} onClick={onDeposit}>
                {submitting ? t('submitting') : t('openButton')}
            </Button>

            <div className="rounded-md border border-border-subtle bg-bg-base p-3 space-y-1">
                <p className="text-xs uppercase tracking-wider text-warning">{t('riskTitle')}</p>
                <ul className="text-xs text-fg-muted list-disc pl-4 space-y-0.5">
                    <li>{t('risk1')}</li>
                    <li>{t('risk2')}</li>
                    <li>{t('risk3')}</li>
                </ul>
            </div>
        </div>
    );
}
