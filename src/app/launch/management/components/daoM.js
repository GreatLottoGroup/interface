'use client';

import { useState, useEffect, useRef, useContext } from 'react'
import { isAddress } from 'viem'

import { parseAmount } from '@/launch/hooks/globalVars'
import useDaoCoin from '@/launch/hooks/contracts/DaoCoin'

import Card from '@/launch/components/card'
import WriteBtn from '@/launch/components/writeBtn'
import Metric, { MetricList } from '@/launch/components/metric'
import { gldc } from '@/launch/components/coinShow'
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext'
import { cn } from '@/lib/cn'

const inputCls = cn(
    'h-10 px-3 rounded-md text-sm font-mono min-w-0',
    'border border-border-subtle bg-bg-overlay text-fg',
    'placeholder:text-fg-muted',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan'
);

export default function DaoManagement() {

    const [total, setTotal] = useState(0);
    const [disShare, setDisShare] = useState(0);
    const mintAmountEl = useRef(null);
    const mintAddressEl = useRef(null);
    const setGlobalToast = useContext(SetGlobalToastContext);

    const { mint, getDistributableShares, isLoading, isPending, totalSupply } = useDaoCoin();

    const initData = async () => {
        setTotal(await totalSupply());
        setDisShare(await getDistributableShares());
    };

    const mintExecute = async () => {
        let amount = mintAmountEl.current.value;
        const addr = mintAddressEl.current.value;
        amount = parseAmount(amount);
        if (amount <= disShare && isAddress(addr)) {
            const tx = await mint(addr, amount);
            if (tx) {
                mintAmountEl.current.value = '';
                mintAddressEl.current.value = '';
                initData();
            }
        } else {
            setGlobalToast({ status: 'error', subTitle: 'mint', message: 'Please enter the correct value & address' });
        }
    };

    useEffect(() => {
        initData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <Card title="Dao Coin Mint" reload={initData}>
            <div className="flex flex-col gap-4">
                <MetricList>
                    <Metric label="Total Supply">{gldc(total)}</Metric>
                    <Metric label="Distributable Shares">{gldc(disShare)}</Metric>
                </MetricList>

                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] gap-2">
                    <input ref={mintAddressEl} type="text" placeholder="To address..." className={inputCls} />
                    <input ref={mintAmountEl}  type="number" placeholder="Amount..." className={inputCls} />
                    <WriteBtn action={mintExecute} isLoading={isLoading || isPending} variant="primary" size="md" className="whitespace-nowrap">
                        Mint
                    </WriteBtn>
                </div>
            </div>
        </Card>
    );
}
