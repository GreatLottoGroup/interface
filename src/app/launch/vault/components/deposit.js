'use client';
import { useState, useEffect, useContext } from 'react';
import { useAccount } from 'wagmi';
import { useTranslations } from 'next-intl';
import useSalesVault from '@/launch/hooks/contracts/SalesVault';
import useCoin from '@/launch/hooks/coin';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';
import { Button } from '@/components/ui/button';
import { formatAmount, parseAmount } from '@/launch/hooks/globalVars';

export default function VaultDeposit() {
    const { address } = useAccount();
    const t = useTranslations('Vault.deposit');
    const { SalesVaultContractAddress, maxMint, maxDeposit, deposit, assetAddress } = useSalesVault();
    const { increaseAllowance, getAllowance } = useCoin();
    const setGlobalToast = useContext(SetGlobalToastContext);

    const [remainShares, setRemainShares] = useState(0n);
    const [remainAssets, setRemainAssets] = useState(0n);
    const [glc, setGlc] = useState(null);
    const [input, setInput] = useState('');
    const [busy, setBusy] = useState(false);

    const refresh = async () => {
        if (!address) return;
        const [mm, md, asset] = await Promise.all([maxMint(address), maxDeposit(address), assetAddress()]);
        setRemainShares(mm); setRemainAssets(md); setGlc(asset);
    };
    useEffect(() => {
        let alive = true;
        (async () => { if (alive) await refresh(); })();
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [address]);

    const full = remainShares === 0n;
    const wantAssets = input ? parseAmount(input, 18) : 0n;
    const overCap = wantAssets > remainAssets;

    const onDeposit = async () => {
        if (full || overCap || wantAssets <= 0n || busy) return;
        setBusy(true);
        try {
            // Fresh read (D6): gates whether we skip the approve. No write invalidates the coin
            // prefix, so a 60s-stale allowance could skip a needed approve → deposit reverts.
            const allowance = await getAllowance(SalesVaultContractAddress, glc, { fresh: true });
            if (allowance < wantAssets) {
                // useWrite never throws; a rejected/failed approve returns undefined
                // and fires its own error toast. Bail before deposit (which would
                // otherwise revert on insufficient allowance → a second error toast).
                const approved = await increaseAllowance(SalesVaultContractAddress, wantAssets, glc);
                if (!approved) return;
            }
            const tx = await deposit(wantAssets);
            if (tx) {
                setGlobalToast({ status: 'success', subTitle: t('toastSubject'), message: t('toastSuccess') });
                setInput('');
                await refresh();
            }
        } catch (e) {
            setGlobalToast({ status: 'error', subTitle: t('toastSubject'), message: e?.shortMessage || e?.message || String(e) });
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="space-y-2">
            <p className="text-sm text-fg-secondary">
                {t('remainingShares')}: <span className="font-mono">{formatAmount(remainShares, 18)}</span> ·
                {' '}{t('remainingAssets')}: <span className="font-mono">{formatAmount(remainAssets, 18)}</span>
            </p>
            {full ? (
                <p className="text-sm text-warning">{t('capFull')}</p>
            ) : (
                <>
                    <input className="w-full rounded border border-border-subtle bg-bg-base px-3 py-2 font-mono"
                        placeholder={t('amountPlaceholder')} value={input} onChange={(e) => setInput(e.target.value)} />
                    {overCap && <p className="text-sm text-warning">{t('overCap')}</p>}
                    <button type="button" className="text-xs text-accent-cyan underline"
                        onClick={() => setInput(formatAmount(remainAssets, 18))}>{t('max')}</button>
                    <br/>
                    <Button disabled={full || overCap || wantAssets <= 0n || busy} onClick={onDeposit}>{t('button')}</Button>
                </>
            )}
        </div>
    );
}
