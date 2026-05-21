'use client';

import { useState, useEffect, useRef } from 'react'
import { isAddress } from 'viem'

import useGreatLottoNft from '@/launch/hooks/contracts/GreatLottoNft'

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

export default function NftManagement() {

    const [svgAddress, setSvgAddress] = useState('');
    const svgAddressEl = useRef(null);

    const { getNFTSVGAddress, changeNFTSVGAddress, isLoading, isPending } = useGreatLottoNft();

    const refreshSvgAddress = async () => {
        const addr = await getNFTSVGAddress();
        setSvgAddress(addr);
    };

    const changeNFTSVGAddressExecute = async () => {
        const addr = svgAddressEl.current.value;
        if (!isAddress(addr)) return;
        const tx = await changeNFTSVGAddress(addr);
        if (tx) {
            refreshSvgAddress();
            svgAddressEl.current.value = '';
        }
    };

    useEffect(() => {
        refreshSvgAddress();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <Card title="Change NFT SVG Contract" reload={refreshSvgAddress}>
            <div className="flex flex-col gap-4">
                <MetricList>
                    <Metric label="SVG Contract">
                        <span className="font-mono text-xs break-all">{svgAddress || '—'}</span>
                    </Metric>
                </MetricList>
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <input ref={svgAddressEl} type="text" placeholder="New address..." className={inputCls} />
                    <WriteBtn action={changeNFTSVGAddressExecute} isLoading={isLoading || isPending} variant="primary" size="md" className="whitespace-nowrap">
                        Change
                    </WriteBtn>
                </div>
            </div>
        </Card>
    );
}
