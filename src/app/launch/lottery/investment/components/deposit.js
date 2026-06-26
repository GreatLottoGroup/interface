'use client';

import { useState, useEffect, useContext } from 'react';
import { useAccount } from 'wagmi';
import { useTranslations } from 'next-intl';

import usePrizePool from '@/launch/hooks/contracts/PrizePool';
import useCoin from '@/launch/hooks/coin';
import useAddress from '@/launch/hooks/address';
import useDeadline from '@/launch/hooks/deadline';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';
import { formatAmount, parseAmount } from '@/launch/hooks/globalVars';

import { Button } from '@/components/ui/button';
import Metric, { MetricList } from '@/launch/components/metric';

export default function InvestmentDeposit({ onDeposited }) {
    const { address } = useAccount();
    const t = useTranslations('Investment.deposit');
    const { PrizePoolContractAddress, CoinList } = useAddress();
    const { investmentDeposit, getContractPool, getTotalPoolRemaining } = usePrizePool();
    const { getAllowance, increaseAllowance } = useCoin();
    const { getDeadline } = useDeadline();
    const setGlobalToast = useContext(SetGlobalToastContext);

    // Only coins with a resolved on-chain address can be deposited.
    const coins = Object.keys(CoinList).filter((name) => !!CoinList[name].address);

    const [coin, setCoin] = useState(coins[0] || '');
    const [input, setInput] = useState('');
    const [contractPool, setContractPool] = useState(0n);
    const [totalRemaining, setTotalRemaining] = useState(0n);
    const [busy, setBusy] = useState(false);

    const refresh = async () => {
        const [cp, tr] = await Promise.all([getContractPool(), getTotalPoolRemaining()]);
        return { cp, tr };
    };

    useEffect(() => {
        let alive = true;
        (async () => {
            const { cp, tr } = await refresh();
            if (!alive) return;
            setContractPool(cp);
            setTotalRemaining(tr);
        })();
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [address]);

    // If the coin set arrives after first render, lock in a default.
    useEffect(() => {
        if (!coin && coins.length) setCoin(coins[0]);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [coins.length]);

    const decimals = coin ? CoinList[coin].decimals : 18;
    const tokenAddr = coin ? CoinList[coin].address : undefined;
    const wantAmount = input ? parseAmount(input, decimals) : 0n;

    const onDeposit = async () => {
        if (!address || !tokenAddr || wantAmount <= 0n || busy) return;
        setBusy(true);
        try {
            const allowance = await getAllowance(PrizePoolContractAddress, tokenAddr);
            if (allowance < wantAmount) {
                // useWrite never throws; a rejected/failed approve returns undefined
                // and fires its own error toast. Bail before investmentDeposit (which
                // would otherwise revert on insufficient allowance → a second toast).
                const approved = await increaseAllowance(PrizePoolContractAddress, wantAmount, tokenAddr);
                if (!approved) return;
            }
            const deadline = await getDeadline();
            const tx = await investmentDeposit(tokenAddr, wantAmount, deadline);
            if (tx) {
                setGlobalToast({ status: 'success', subTitle: t('toastSubject'), message: t('toastSuccess') });
                setInput('');
                const { cp, tr } = await refresh();
                setContractPool(cp);
                setTotalRemaining(tr);
                onDeposited?.();
            }
        } catch (e) {
            setGlobalToast({ status: 'error', subTitle: t('toastSubject'), message: e?.shortMessage || e?.message || String(e) });
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="space-y-4">
            <MetricList>
                <Metric label={t('contractPool')}>
                    <span className="font-mono text-fg">{formatAmount(contractPool, 18)}</span>
                </Metric>
                <Metric label={t('totalPoolRemaining')}>
                    <span className="font-mono text-fg">{formatAmount(totalRemaining, 18)}</span>
                </Metric>
            </MetricList>

            <div className="flex flex-wrap items-center gap-2">
                {coins.map((name) => (
                    <button
                        key={name}
                        type="button"
                        onClick={() => setCoin(name)}
                        className={
                            'px-3 py-1.5 rounded-md border text-xs font-mono transition-colors ' +
                            (coin === name
                                ? 'border-accent-cyan text-accent-cyan bg-bg-overlay'
                                : 'border-border-subtle text-fg-secondary hover:text-fg')
                        }
                    >
                        {name}
                    </button>
                ))}
            </div>

            <input
                className="w-full rounded border border-border-subtle bg-bg-base px-3 py-2 font-mono"
                placeholder={t('amountPlaceholder', { coin: coin || t('coinFallback') })}
                value={input}
                onChange={(e) => setInput(e.target.value)}
            />

            <Button disabled={!tokenAddr || wantAmount <= 0n || busy} onClick={onDeposit}>
                {busy ? t('submitting') : t('openButton')}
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
