'use client';

import { useState, useEffect, useRef } from 'react'
import { isAddress } from 'viem'
import { useTranslations } from 'next-intl'

import useScratchCardNFT from '@/launch/hooks/contracts/ScratchCardNFT'
import useGreatLottoNft from '@/launch/hooks/contracts/GreatLottoNft'
import useInvestmentPosition from '@/launch/hooks/contracts/InvestmentPosition'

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

/** One SVG-renderer row: current address + new-address input + Change. */
function SvgRow({ label, current, onChange, isLoading }) {
    const t = useTranslations('Management.nftSvg');
    const addrEl = useRef(null);

    const changeExecute = async () => {
        const addr = addrEl.current.value;
        if (!isAddress(addr)) return;
        const tx = await onChange(addr);
        if (tx) addrEl.current.value = '';
    };

    return (
        <div className="flex flex-col gap-2">
            <MetricList>
                <Metric label={label}>
                    <span className="font-mono text-xs break-all">{current || '—'}</span>
                </Metric>
            </MetricList>
            <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-2">
                <input ref={addrEl} type="text" placeholder={t('placeholder')} className={inputCls} />
                <WriteBtn action={changeExecute} isLoading={isLoading} variant="primary" size="md" className="whitespace-nowrap">
                    {t('changeButton')}
                </WriteBtn>
            </div>
        </div>
    );
}

export default function NftSvgM() {

    const t = useTranslations('Management.nftSvg');
    const scNft = useScratchCardNFT();
    const lottoNft = useGreatLottoNft();
    const position = useInvestmentPosition();

    const [scSvg, setScSvg] = useState('');
    const [lottoSvg, setLottoSvg] = useState('');
    const [positionSvg, setPositionSvg] = useState('');

    const refresh = async () => {
        try { setScSvg(await scNft.getNFTSVGAddress()); } catch { setScSvg(''); }
        try { setLottoSvg(await lottoNft.getNFTSVGAddress()); } catch { setLottoSvg(''); }
        try { setPositionSvg(await position.getSVGAddress()); } catch { setPositionSvg(''); }
    };

    const changeSc = async (addr) => {
        const tx = await scNft.changeNFTSVGAddress(addr);
        if (tx) refresh();
        return tx;
    };
    const changeLotto = async (addr) => {
        const tx = await lottoNft.changeNFTSVGAddress(addr);
        if (tx) refresh();
        return tx;
    };
    const changePosition = async (addr) => {
        const tx = await position.changeSVGAddress(addr);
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
                <SvgRow
                    label={t('scLabel')}
                    current={scSvg}
                    onChange={changeSc}
                    isLoading={scNft.isLoading || scNft.isPending}
                />
                <SvgRow
                    label={t('lottoLabel')}
                    current={lottoSvg}
                    onChange={changeLotto}
                    isLoading={lottoNft.isLoading || lottoNft.isPending}
                />
                <SvgRow
                    label={t('positionLabel')}
                    current={positionSvg}
                    onChange={changePosition}
                    isLoading={position.isLoading || position.isPending}
                />
            </div>
        </Card>
    );
}
