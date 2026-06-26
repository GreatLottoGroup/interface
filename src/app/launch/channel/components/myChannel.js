'use client';

import { useState, useEffect, useRef, useContext } from 'react'
import { useAccount } from 'wagmi'
import { useTranslations } from 'next-intl'

import useSalesChannel from '@/launch/hooks/contracts/SalesChannel'
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext'
import Card from '@/launch/components/card'
import WriteBtn from '@/launch/components/writeBtn'
import Metric, { MetricList } from '@/launch/components/metric'
import { GreatCoinDecimals, formatAmount } from '@/launch/hooks/globalVars'
import { cn } from '@/lib/cn'

const inputCls = cn(
    'h-10 px-3 rounded-md text-sm font-mono min-w-0',
    'border border-border-subtle bg-bg-overlay text-fg',
    'placeholder:text-fg-muted',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan'
);

export default function MyChannel() {

    const { address: accountAddress } = useAccount();
    const t = useTranslations('Channel.myChannel');
    const setGlobalToast = useContext(SetGlobalToastContext);

    const [channelData, setChannelData] = useState({});
    const [busy, setBusy] = useState(false);
    const channelNameEl = useRef(null);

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
                            <span className="font-mono text-sm text-accent-cyan">{formatAmount(channelData.pending, GreatCoinDecimals)} GLC</span>
                        </Metric>
                        <Metric label={t('accrued')}>
                            <span className="font-mono text-sm">{formatAmount(channelData.accrued, GreatCoinDecimals)} GLC</span>
                        </Metric>
                        <Metric label={t('withdrawn')}>
                            <span className="font-mono text-sm text-fg-secondary">{formatAmount(channelData.withdrawn, GreatCoinDecimals)} GLC</span>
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
