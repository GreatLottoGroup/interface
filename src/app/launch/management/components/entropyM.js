'use client';

import { useState, useEffect, useRef, useContext } from 'react'
import { isAddress } from 'viem'
import { useTranslations } from 'next-intl'

import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext'

import useScratchCard from '@/launch/hooks/contracts/ScratchCard'
import useGreatLotto from '@/launch/hooks/contracts/GreatLotto'

import Card from '@/launch/components/card'
import WriteBtn from '@/launch/components/writeBtn'
import Metric, { MetricList } from '@/launch/components/metric'
import { cn } from '@/lib/cn'

const inputCls = cn(
    'h-10 px-3 rounded-md text-sm font-mono min-w-0',
    'border border-border-subtle bg-bg-overlay text-fg',
    'placeholder:text-fg-muted',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan'
);

// Contract-enforced bounds (EntropyConsumerBase). Mirror them client-side so an
// out-of-range value is rejected with clear feedback instead of being sent and
// reverting on-chain (which would still cost the admin a failed tx).
const GAS_MIN = 100_000;
const GAS_MAX = 5_000_000;
const TIMEOUT_MIN = 60;
const TIMEOUT_MAX = 86_400;

/**
 * Entropy governance block for one contract.
 * `api` = { current: {provider, gas, timeout}, setProvider, setGas, setTimeout, isLoading, refresh }.
 */
function EntropyBlock({ title, api }) {
    const t = useTranslations('Management.entropy');
    const setGlobalToast = useContext(SetGlobalToastContext);
    const providerEl = useRef(null);
    const gasEl = useRef(null);
    const timeoutEl = useRef(null);

    const warnBound = (min, max) => {
        setGlobalToast?.({ status: 'warning', subTitle: title, message: t('boundError', { min, max }) });
    };

    const setProviderExecute = async () => {
        const addr = providerEl.current.value;
        if (!isAddress(addr)) return;
        const tx = await api.setProvider(addr);
        if (tx) providerEl.current.value = '';
    };

    const setGasExecute = async () => {
        const n = Number(gasEl.current.value);
        if (!Number.isInteger(n) || n < GAS_MIN || n > GAS_MAX) {
            warnBound(GAS_MIN, GAS_MAX);
            return;
        }
        const tx = await api.setGas(n);
        if (tx) gasEl.current.value = '';
    };

    const setTimeoutExecute = async () => {
        const n = Number(timeoutEl.current.value);
        if (!Number.isInteger(n) || n < TIMEOUT_MIN || n > TIMEOUT_MAX) {
            warnBound(TIMEOUT_MIN, TIMEOUT_MAX);
            return;
        }
        const tx = await api.setTimeout(BigInt(n));
        if (tx) timeoutEl.current.value = '';
    };

    return (
        <Card title={title} reload={api.refresh}>
            <div className="flex flex-col gap-4">
                <MetricList>
                    <Metric label={t('provider')}>
                        <span className="font-mono text-xs break-all">{api.current.provider || '—'}</span>
                    </Metric>
                    <Metric label={t('gas')}>
                        <span className="font-mono text-sm">{api.current.gas != null ? String(api.current.gas) : '—'}</span>
                    </Metric>
                    <Metric label={t('timeout')}>
                        <span className="font-mono text-sm">{api.current.timeout != null ? String(api.current.timeout) : '—'}</span>
                    </Metric>
                </MetricList>

                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <input ref={providerEl} type="text" placeholder={t('providerPlaceholder')} className={inputCls} />
                    <WriteBtn action={setProviderExecute} isLoading={api.isLoading} variant="primary" size="md" className="whitespace-nowrap">
                        {t('setProvider')}
                    </WriteBtn>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <input ref={gasEl} type="number" min={GAS_MIN} max={GAS_MAX} step="1" placeholder={t('gasPlaceholder', { min: GAS_MIN, max: GAS_MAX })} className={inputCls} />
                    <WriteBtn action={setGasExecute} isLoading={api.isLoading} variant="primary" size="md" className="whitespace-nowrap">
                        {t('setGas')}
                    </WriteBtn>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <input ref={timeoutEl} type="number" min={TIMEOUT_MIN} max={TIMEOUT_MAX} step="1" placeholder={t('timeoutPlaceholder', { min: TIMEOUT_MIN, max: TIMEOUT_MAX })} className={inputCls} />
                    <WriteBtn action={setTimeoutExecute} isLoading={api.isLoading} variant="primary" size="md" className="whitespace-nowrap">
                        {t('setTimeout')}
                    </WriteBtn>
                </div>
            </div>
        </Card>
    );
}

export default function EntropyM() {

    const t = useTranslations('Management.entropy');
    const sc = useScratchCard();
    const lotto = useGreatLotto();

    const [scState, setScState] = useState({ provider: '', gas: null, timeout: null });
    const [lottoState, setLottoState] = useState({ provider: '', gas: null, timeout: null });

    const refreshSc = async () => {
        const next = { provider: '', gas: null, timeout: null };
        try { next.provider = await sc.entropyProvider(); } catch { /* keep */ }
        try { next.gas = String(await sc.callbackGasLimit()); } catch { /* keep */ }
        try { next.timeout = String(await sc.entropyTimeout()); } catch { /* keep */ }
        setScState(next);
    };

    const refreshLotto = async () => {
        const next = { provider: '', gas: null, timeout: null };
        try { next.provider = await lotto.getEntropyProvider(); } catch { /* keep */ }
        try { next.gas = String(await lotto.getCallbackGasLimit()); } catch { /* keep */ }
        try { next.timeout = String(await lotto.getEntropyTimeout()); } catch { /* keep */ }
        setLottoState(next);
    };

    useEffect(() => {
        refreshSc();
        refreshLotto();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const scApi = {
        current: scState,
        refresh: refreshSc,
        isLoading: sc.isLoading || sc.isPending,
        setProvider: async (a) => { const tx = await sc.setEntropyProvider(a); if (tx) refreshSc(); return tx; },
        setGas: async (n) => { const tx = await sc.setCallbackGasLimit(n); if (tx) refreshSc(); return tx; },
        setTimeout: async (n) => { const tx = await sc.setEntropyTimeout(n); if (tx) refreshSc(); return tx; },
    };

    const lottoApi = {
        current: lottoState,
        refresh: refreshLotto,
        isLoading: lotto.isLoading || lotto.isPending,
        setProvider: async (a) => { const tx = await lotto.setEntropyProvider(a); if (tx) refreshLotto(); return tx; },
        setGas: async (n) => { const tx = await lotto.setCallbackGasLimit(n); if (tx) refreshLotto(); return tx; },
        setTimeout: async (n) => { const tx = await lotto.setEntropyTimeout(n); if (tx) refreshLotto(); return tx; },
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <EntropyBlock title={t('scTitle')} api={scApi} />
            <EntropyBlock title={t('lottoTitle')} api={lottoApi} />
        </div>
    );
}
