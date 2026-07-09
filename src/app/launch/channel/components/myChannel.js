'use client';

import { useState, useEffect, useRef, useContext } from 'react'
import { useAccount } from 'wagmi'
import { useTranslations } from 'next-intl'
import { Copy } from 'lucide-react'

import useSalesChannel from '@/launch/hooks/contracts/SalesChannel'
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext'
import Card from '@/launch/components/card'
import WriteBtn from '@/launch/components/writeBtn'
import Metric, { MetricList } from '@/launch/components/metric'
import { GreatCoinDecimals, formatAmount } from '@/launch/hooks/globalVars'
import { inputField } from '@/launch/components/inputStyles'

const inputCls = inputField;

export default function MyChannel() {

    const { address: accountAddress } = useAccount();
    const t = useTranslations('Channel.myChannel');
    const setGlobalToast = useContext(SetGlobalToastContext);

    const [channelData, setChannelData] = useState({});
    const [busy, setBusy] = useState(false);
    const channelNameEl = useRef(null);

    // origin for shareable promo links; resolved on mount (client-only, safe for static export).
    const [origin, setOrigin] = useState('');
    useEffect(() => { if (typeof window !== 'undefined') setOrigin(window.location.origin); }, []);

    const {
        getChannelByAddr,
        registerChannel, changeChannelName,
        withdraw, pendingOf, accruedOf, withdrawnOf,
        isLoading, isPending,
    } = useSalesChannel();

    const refreshMyChannel = async (alive = () => true) => {
        const [chnId, name] = await getChannelByAddr();
        if (chnId > 0n) {
            const [pending, accrued, withdrawn] = await Promise.all([
                pendingOf(chnId), accruedOf(chnId), withdrawnOf(chnId),
            ]);
            if (alive()) setChannelData({ chnId, name, pending, accrued, withdrawn });
        } else {
            if (alive()) setChannelData({});
        }
    };

    const withdrawExecute = async () => {
        if (busy) return;
        setBusy(true);
        try {
            const tx = await withdraw();
            if (tx) {
                setGlobalToast({ status: 'success', subTitle: t('toastSubject'), message: t('toastWithdrawn') });
                await refreshMyChannel();
            }
        } finally {
            setBusy(false);
        }
    };

    const registerChannelExecute = async () => {
        if (busy) return;
        const name = channelNameEl.current?.value?.trim();
        if (!name) {
            setGlobalToast({ status: 'error', subTitle: t('toastSubject'), message: t('toastNameRequired') });
            return;
        }
        setBusy(true);
        try {
            const tx = await registerChannel(name);
            if (tx) {
                setGlobalToast({ status: 'success', subTitle: t('toastSubject'), message: t('toastRegistered') });
                if (channelNameEl.current) channelNameEl.current.value = '';
                await refreshMyChannel();
            }
        } finally {
            setBusy(false);
        }
    };

    const changeChannelNameExecute = async () => {
        if (busy) return;
        const name = channelNameEl.current?.value?.trim();
        if (!name) {
            setGlobalToast({ status: 'error', subTitle: t('toastSubject'), message: t('toastNameRequired') });
            return;
        }
        setBusy(true);
        try {
            const tx = await changeChannelName(name);
            if (tx) {
                setGlobalToast({ status: 'success', subTitle: t('toastSubject'), message: t('toastNameUpdated') });
                if (channelNameEl.current) channelNameEl.current.value = '';
                await refreshMyChannel();
            }
        } finally {
            setBusy(false);
        }
    };

    // Copy a promo link to the clipboard. Not a write tx — uses the Clipboard API with a
    // legacy execCommand fallback for non-secure contexts / older browsers.
    const copyLink = async (url) => {
        let ok = false;
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(url);
                ok = true;
            } else {
                const ta = document.createElement('textarea');
                ta.value = url;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.focus();
                ta.select();
                ok = document.execCommand('copy');
                document.body.removeChild(ta);
            }
        } catch { ok = false; }
        setGlobalToast({
            status: ok ? 'success' : 'error',
            subTitle: t('toastSubject'),
            message: ok ? t('toastCopied') : t('toastCopyFailed'),
        });
    };

    useEffect(() => {
        let alive = true;
        refreshMyChannel(() => alive);
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountAddress]);

    const isRegistered  = channelData?.chnId > 0n;
    const hasPending    = isRegistered && channelData?.pending > 0n;
    const isWorking     = isLoading || isPending || busy;

    return (
        <Card title={t('title')} reload={refreshMyChannel}>
            <div className="flex flex-col gap-4">
                {isRegistered && (
                    <MetricList>
                        <Metric label={t('channelId')}>
                            <span className="font-mono text-sm">{channelData.chnId.toString()}</span>
                        </Metric>
                        <Metric label={t('channelName')}>
                            <span className="text-sm">{channelData.name}</span>
                        </Metric>
                        <Metric label={t('pending')}>
                            <span data-testid="channel-pending" className="font-mono text-sm text-accent-cyan">{formatAmount(channelData.pending, GreatCoinDecimals)} GLC</span>
                        </Metric>
                        <Metric label={t('accrued')}>
                            <span className="font-mono text-sm">{formatAmount(channelData.accrued, GreatCoinDecimals)} GLC</span>
                        </Metric>
                        <Metric label={t('withdrawn')}>
                            <span data-testid="channel-withdrawn" className="font-mono text-sm text-fg-secondary">{formatAmount(channelData.withdrawn, GreatCoinDecimals)} GLC</span>
                        </Metric>
                    </MetricList>
                )}

                {isRegistered && (
                    <WriteBtn
                        action={withdrawExecute}
                        isLoading={isWorking}
                        disabled={!hasPending}
                        variant="primary"
                        size="md"
                        className="w-full whitespace-nowrap"
                    >
                        {t('withdrawButton')}
                    </WriteBtn>
                )}

                {isRegistered && (
                    <div className="flex flex-col gap-2">
                        <span className="text-xs uppercase tracking-wider text-fg-muted">{t('promoTitle')}</span>
                        {[
                            { key: 'home', url: `${origin}?chn=${channelData.chnId}` },
                            { key: 'lottery', url: `${origin}/launch/lottery/buy-ticket?chn=${channelData.chnId}` },
                            { key: 'scratchcard', url: `${origin}/launch/scratchcard/buy-card?chn=${channelData.chnId}` },
                        ].map(({ key, url }) => (
                            <div key={key} className="flex flex-col gap-1">
                                <span className="text-xs text-fg-secondary">{t(`promo_${key}`)}</span>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="text"
                                        readOnly
                                        value={url}
                                        data-testid={`promo-link-${key}`}
                                        onFocus={(e) => e.target.select()}
                                        className={`${inputCls} flex-1 font-mono text-xs`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => copyLink(url)}
                                        data-testid={`promo-copy-${key}`}
                                        aria-label={t('copyButton')}
                                        className="shrink-0 inline-flex items-center gap-1 rounded-md border border-border-subtle px-3 py-2 text-xs text-fg hover:bg-white/[0.04]"
                                    >
                                        <Copy size={14} />
                                        <span className="hidden sm:inline">{t('copyButton')}</span>
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                <div className="flex flex-col gap-2">
                    <span className="text-xs uppercase tracking-wider text-fg-muted">
                        {isRegistered ? t('changeNameLabel') : t('registerLabel')}
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-2">
                        <input
                            ref={channelNameEl}
                            type="text"
                            placeholder={t('namePlaceholder')}
                            className={inputCls}
                        />
                        <WriteBtn
                            action={isRegistered ? changeChannelNameExecute : registerChannelExecute}
                            isLoading={isWorking}
                            variant="primary"
                            size="md"
                            className="w-full sm:w-auto whitespace-nowrap"
                        >
                            {isRegistered ? t('changeNameButton') : t('registerButton')}
                        </WriteBtn>
                    </div>
                </div>
            </div>
        </Card>
    );
}
