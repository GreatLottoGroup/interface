'use client';

import { useState, useEffect, useRef } from 'react'
import { useTranslations } from 'next-intl'

import usePrizePool from '@/launch/hooks/contracts/PrizePool'
import useScratchCardPrizePool from '@/launch/hooks/contracts/ScratchCardPrizePool'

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

/** A single sell-benefit-rate row: shows current rate (‰), input + setter. */
function RateRow({ label, current, onSet, isLoading }) {
    const t = useTranslations('Management.benefitRate');
    const rateEl = useRef(null);

    const setExecute = async () => {
        const raw = rateEl.current.value;
        const n = Number(raw);
        // rate is permille (‰), integer, contract hard-caps at 50
        if (!Number.isInteger(n) || n < 0 || n > 50) return;
        const tx = await onSet(n);
        if (tx) rateEl.current.value = '';
    };

    return (
        <div className="flex flex-col gap-2">
            <MetricList>
                <Metric label={label}>
                    <span className="font-mono text-sm">{current != null ? `${current} ‰` : '—'}</span>
                </Metric>
            </MetricList>
            <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-2">
                <input ref={rateEl} type="number" min="0" max="50" step="1" placeholder={t('placeholder')} className={inputCls} />
                <WriteBtn action={setExecute} isLoading={isLoading} variant="primary" size="md" className="whitespace-nowrap">
                    {t('setButton')}
                </WriteBtn>
            </div>
        </div>
    );
}

export default function BenefitRateM() {

    const t = useTranslations('Management.benefitRate');
    const lottoPool = usePrizePool();
    const scPool = useScratchCardPrizePool();

    const [lottoRate, setLottoRate] = useState(null);
    const [scRate, setScRate] = useState(null);

    const refresh = async () => {
        try { setLottoRate(Number(await lottoPool.sellBenefitRate())); } catch { setLottoRate(null); }
        try { setScRate(Number(await scPool.sellBenefitRate())); } catch { setScRate(null); }
    };

    const setLotto = async (rate) => {
        const tx = await lottoPool.setSellBenefitRate(rate);
        if (tx) refresh();
        return tx;
    };

    const setSc = async (rate) => {
        const tx = await scPool.setSellBenefitRate(rate);
        if (tx) refresh();
        return tx;
    };

    useEffect(() => {
        refresh();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <Card title={t('title')} reload={refresh}>
            <div className="flex flex-col gap-6">
                <RateRow
                    label={t('lottoLabel')}
                    current={lottoRate}
                    onSet={setLotto}
                    isLoading={lottoPool.isLoading || lottoPool.isPending}
                />
                <RateRow
                    label={t('scLabel')}
                    current={scRate}
                    onSet={setSc}
                    isLoading={scPool.isLoading || scPool.isPending}
                />
            </div>
        </Card>
    );
}
