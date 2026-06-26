'use client';

import { useRef, useContext } from 'react'
import { useAccount } from 'wagmi'
import { isAddress } from 'viem'
import { useTranslations } from 'next-intl'

import { parseAmount } from '@/launch/hooks/globalVars'
import useWrite from '@/launch/hooks/write'
import GreatCoinABI from '../abi/GreatLottoCoinTest'

import Card from '@/launch/components/card'
import WriteBtn from '@/launch/components/writeBtn'
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext'
import { cn } from '@/lib/cn'

const inputCls = cn(
    'h-10 px-3 rounded-md text-sm font-mono min-w-0',
    'border border-border-subtle bg-bg-overlay text-fg',
    'placeholder:text-fg-muted',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan'
);

export default function MintCoinBase({ coinAddress, coinName }) {

    const t = useTranslations('Management.testCoin');
    const mintAmountEl  = useRef(null);
    const mintAddressEl = useRef(null);
    const burnAmountEl  = useRef(null);
    const burnAddressEl = useRef(null);
    const setGlobalToast = useContext(SetGlobalToastContext);

    const { address: accountAddress } = useAccount();
    const { write, isLoading, isPending } = useWrite();

    const mintFor = async (addr, amt) => {
        const [tx] = await write({
            account: accountAddress,
            address: coinAddress,
            abi: GreatCoinABI,
            functionName: 'mintFor',
            args: [addr, amt],
        });
        return tx;
    };

    const burnFrom = async (addr, amt) => {
        const [tx] = await write({
            account: accountAddress,
            address: coinAddress,
            abi: GreatCoinABI,
            functionName: 'burnFrom',
            args: [addr, amt],
        });
        return tx;
    };

    const mintExecute = async () => {
        let amt  = mintAmountEl.current.value;
        const addr = mintAddressEl.current.value;
        amt = parseAmount(amt);
        if (amt > 0n && isAddress(addr)) {
            const tx = await mintFor(addr, amt);
            if (tx) {
                mintAmountEl.current.value = '';
                mintAddressEl.current.value = '';
            }
        } else {
            setGlobalToast({ status: 'error', subTitle: t('mintSubject'), message: t('invalidInput') });
        }
    };

    const burnExecute = async () => {
        let amt  = burnAmountEl.current.value;
        const addr = burnAddressEl.current.value;
        amt = parseAmount(amt);
        if (amt > 0n && isAddress(addr)) {
            const tx = await burnFrom(addr, amt);
            if (tx) {
                burnAmountEl.current.value = '';
                burnAddressEl.current.value = '';
            }
        } else {
            setGlobalToast({ status: 'error', subTitle: t('burnSubject'), message: t('invalidInput') });
        }
    };

    const Row = ({ addrRef, amountRef, action, label, variant }) => (
        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] gap-2">
            <input ref={addrRef}   type="text"   placeholder={t('toAddressPlaceholder')} className={inputCls} />
            <input ref={amountRef} type="number" placeholder={t('amountPlaceholder')}     className={inputCls} />
            <WriteBtn action={action} isLoading={isLoading || isPending} variant={variant} size="md" className="whitespace-nowrap">
                {label}
            </WriteBtn>
        </div>
    );

    return (
        <div className="flex flex-col gap-4">
            <Card title={t('mintTitle', { coin: coinName })}>
                <Row addrRef={mintAddressEl} amountRef={mintAmountEl} action={mintExecute} label={t('mint')} variant="primary" />
            </Card>
            <Card title={t('burnTitle', { coin: coinName })}>
                <Row addrRef={burnAddressEl} amountRef={burnAmountEl} action={burnExecute} label={t('burn')} variant="danger" />
            </Card>
        </div>
    );
}
