'use client';
import { useState, useEffect, useContext } from 'react';
import { useAccount } from 'wagmi';
import { useTranslations } from 'next-intl';
import useSalesVault from '@/launch/hooks/contracts/SalesVault';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';
import { Button } from '@/components/ui/button';
import { formatAmount, parseAmount } from '@/launch/hooks/globalVars';

export default function VaultRedeem() {
    const { address } = useAccount();
    const t = useTranslations('Vault.redeem');
    const { sharesOf, previewRedeem, redeem } = useSalesVault();
    const setGlobalToast = useContext(SetGlobalToastContext);
    const [myShares, setMyShares] = useState(0n);
    const [input, setInput] = useState('');
    const [preview, setPreview] = useState(0n);
    const [busy, setBusy] = useState(false);

    const refreshShares = async () => {
        if (!address) return;
        const s = await sharesOf(address);
        setMyShares(s);
    };

    useEffect(() => {
        let alive = true;
        (async () => { if (address) { const s = await sharesOf(address); if (alive) setMyShares(s); } })();
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [address]);
    // refreshShares() above is reused post-redeem (not in the mount effect so it
    // can't setState after unmount — the mount effect keeps its own `alive` guard).

    const wantShares = input ? parseAmount(input, 18) : 0n;
    const over = wantShares > myShares;

    useEffect(() => {
        let alive = true;
        (async () => {
            if (wantShares > 0n && !over) { const a = await previewRedeem(wantShares); if (alive) setPreview(a); }
            else if (alive) setPreview(0n);
        })();
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [input]);

    const onRedeem = async () => {
        if (over || wantShares <= 0n || busy) return;
        setBusy(true);
        try {
            const tx = await redeem(wantShares);
            if (tx) {
                setGlobalToast({ status: 'success', subTitle: t('toastSubject'), message: t('toastSuccess') });
                setInput('');
                await refreshShares();
            }
        } catch (e) {
            setGlobalToast({ status: 'error', subTitle: t('toastSubject'), message: e?.shortMessage || e?.message || String(e) });
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="space-y-2">
            <p className="text-sm text-fg-secondary">{t('myShares')}: <span data-testid="vault-my-shares" className="font-mono">{formatAmount(myShares, 18)}</span></p>
            <input className="w-full rounded border border-border-subtle bg-bg-base px-3 py-2 font-mono"
                placeholder={t('sharesPlaceholder')} value={input} onChange={(e) => setInput(e.target.value)} />
            <button type="button" className="text-xs text-accent-cyan underline"
                onClick={() => setInput(formatAmount(myShares, 18))}>{t('max')}</button>
            {over && <p className="text-sm text-warning">{t('overShares')}</p>}
            <p className="text-sm text-fg-secondary">{t('youReceive')} <span data-testid="vault-you-receive" className="font-mono">{formatAmount(preview, 18)}</span> GLC</p>
            <Button disabled={over || wantShares <= 0n || busy} onClick={onRedeem}>{t('button')}</Button>
        </div>
    );
}
