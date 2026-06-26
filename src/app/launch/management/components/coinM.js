'use client';

import { useState, useEffect, useCallback } from 'react'
import { useTranslations } from 'next-intl'

import useGreatLottoCoinBase from '@/launch/hooks/contracts/base/GreatLottoCoinBase'
import useAddress from '@/launch/hooks/address'
import { formatAmount } from '@/launch/hooks/globalVars'
import WriteBtn from '@/launch/components/writeBtn'
import { Button } from '@/components/ui/button'

// GreatLottoCoin.recover() mints to the admin the surplus =
//   Σ (underlying stablecoin balance held by the GLC contract, normalized to 18d)
//   − GLC totalSupply
// and reverts GreatLottoCoinBaseNoNeedRecover when there is no surplus. We mirror
// that condition client-side so the button only shows when recover would succeed.
// The GLC ABI exposes neither the token whitelist nor the per-token balance, so we
// enumerate the payToken stablecoins from the address package (the same set GLC wraps).
export default function CoinManagement() {

    const t = useTranslations('Management.coinRecover');
    const { GreatCoinContractAddress, payToken, CoinList } = useAddress();
    const coinAddr = GreatCoinContractAddress;

    const { recover, totalSupply, getBalance, isLoading, isPending } = useGreatLottoCoinBase(coinAddr);

    // coinTotal = GLC totalSupply (18d); baseTotal = normalized underlying balances (18d).
    const [coinTotal, setCoinTotal] = useState(null);
    const [baseTotal, setBaseTotal] = useState(null);

    const refresh = useCallback(async () => {
        if (!coinAddr) return;
        try {
            const supply = await totalSupply(coinAddr);
            // Sum each whitelisted stablecoin's balance held by the GLC contract,
            // scaled to GLC's 18 decimals (mirrors getAmountWithDecimals).
            const names = Object.keys(payToken || {});
            let base = 0n;
            for (const name of names) {
                const tokenAddr = payToken[name];
                if (!tokenAddr) continue;
                const dec = CoinList?.[name]?.decimals ?? 18;
                const bal = await getBalance(coinAddr, tokenAddr);
                base += bal * 10n ** BigInt(18 - dec);
            }
            setCoinTotal(supply);
            setBaseTotal(base);
        } catch {
            setCoinTotal(null);
            setBaseTotal(null);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [coinAddr]);

    useEffect(() => { refresh(); }, [refresh]);

    const recoverExecute = async () => {
        const tx = await recover();
        if (tx) refresh();
    };

    const ready = coinTotal != null && baseTotal != null;
    const recoverable = ready && coinTotal < baseTotal;

    return (
        <div className="mt-3 flex flex-col gap-2">
            {ready && (
                <p className="text-xs text-fg-muted font-mono">
                    {t('surplus')}: {formatAmount(recoverable ? baseTotal - coinTotal : 0n, 18)}
                </p>
            )}
            {recoverable ? (
                <WriteBtn
                    action={recoverExecute}
                    isLoading={isLoading || isPending}
                    variant="primary"
                    size="md"
                >
                    {t('recover')}
                </WriteBtn>
            ) : (
                <Button variant="ghost" size="md" disabled>
                    {t('noRecover')}
                </Button>
            )}
        </div>
    );
}
