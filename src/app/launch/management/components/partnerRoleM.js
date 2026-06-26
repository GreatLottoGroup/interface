'use client';

import { useState, useRef } from 'react'
import { isAddress } from 'viem'
import { useTranslations } from 'next-intl'

import useAddress from '@/launch/hooks/address'
import usePartnerRole from '@/launch/hooks/contracts/usePartnerRole'

import PrizePoolABI from '@/abi/PrizePool.json'
import ScratchCardPrizePoolABI from '@/abi/ScratchCardPrizePool.json'
import GreatLottoNFTABI from '@/abi/GreatLottoNFT.json'
import ScratchCardNFTABI from '@/abi/ScratchCardNFT.json'
import SalesChannelABI from '@/abi/SalesChannel.json'
import InvestmentPositionABI from '@/abi/InvestmentPosition.json'
import GreatLottoCoinABI from '@/abi/GreatLottoCoin.json'

import Card from '@/launch/components/card'
import WriteBtn from '@/launch/components/writeBtn'
import { cn } from '@/lib/cn'

const inputCls = cn(
    'h-10 px-3 rounded-md text-sm font-mono min-w-0',
    'border border-border-subtle bg-bg-overlay text-fg',
    'placeholder:text-fg-muted',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan'
);

const selectCls = cn(
    'h-10 px-3 rounded-md text-sm min-w-0',
    'border border-border-subtle bg-bg-overlay text-fg',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan'
);

// Target contracts that expose PARTNER_CONTRACT_ROLE + grantRole/revokeRole.
// addrKey maps into the resolved useAddress() contract bag.
const TARGETS = [
    { key: 'PrizePool',           label: 'GreatLotto PrizePool', addrKey: 'PrizePoolContractAddress',            abi: PrizePoolABI },
    { key: 'ScratchCardPrizePool', label: 'ScratchCard PrizePool', addrKey: 'ScratchCardPrizePoolContractAddress', abi: ScratchCardPrizePoolABI },
    { key: 'GreatLottoNFT',       label: 'GreatLotto NFT',       addrKey: 'GreatNftContractAddress',             abi: GreatLottoNFTABI },
    { key: 'ScratchCardNFT',      label: 'ScratchCard NFT',      addrKey: 'ScratchCardNFTContractAddress',       abi: ScratchCardNFTABI },
    { key: 'SalesChannel',        label: 'Sales Channel',        addrKey: 'SalesChannelContractAddress',         abi: SalesChannelABI },
    { key: 'InvestmentPosition',  label: 'Investment Position',  addrKey: 'InvestmentPositionContractAddress',   abi: InvestmentPositionABI },
    { key: 'GreatLottoCoin',      label: 'GreatLotto Coin',      addrKey: 'GreatCoinContractAddress',            abi: GreatLottoCoinABI },
];

export default function PartnerRoleM() {

    const t = useTranslations('Management.partnerRole');
    const addresses = useAddress();
    const [targetKey, setTargetKey] = useState(TARGETS[0].key);
    const accountEl = useRef(null);

    const target = TARGETS.find((t) => t.key === targetKey) ?? TARGETS[0];
    const targetAddress = addresses[target.addrKey];

    const { grantRole, revokeRole, isLoading, isPending } = usePartnerRole(targetAddress, target.abi);

    const grantExecute = async () => {
        const account = accountEl.current.value;
        if (!isAddress(account)) return;
        const tx = await grantRole(account);
        if (tx) accountEl.current.value = '';
    };

    const revokeExecute = async () => {
        const account = accountEl.current.value;
        if (!isAddress(account)) return;
        const tx = await revokeRole(account);
        if (tx) accountEl.current.value = '';
    };

    return (
        <Card title={t('title')} subTitle="PARTNER_CONTRACT_ROLE">
            <div className="flex flex-col gap-3">
                <p className="text-xs text-fg-muted">
                    {t('caveat')}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-2">
                    <select
                        value={targetKey}
                        onChange={(e) => setTargetKey(e.target.value)}
                        className={selectCls}
                    >
                        {TARGETS.map((t) => (
                            <option key={t.key} value={t.key}>{t.label}</option>
                        ))}
                    </select>
                    <input ref={accountEl} type="text" placeholder={t('accountPlaceholder')} className={inputCls} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs break-all text-fg-secondary">
                        {t('target')}: {targetAddress || '—'}
                    </span>
                </div>
                <div className="flex flex-wrap gap-2">
                    <WriteBtn action={grantExecute} isLoading={isLoading || isPending} variant="primary" size="md" className="whitespace-nowrap">
                        {t('grant')}
                    </WriteBtn>
                    <WriteBtn action={revokeExecute} isLoading={isLoading || isPending} variant="danger" size="md" className="whitespace-nowrap">
                        {t('revoke')}
                    </WriteBtn>
                </div>
            </div>
        </Card>
    );
}
