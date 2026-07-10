'use client';

import { useRef } from 'react'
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
import { inputField } from '@/launch/components/inputStyles'
import { cn } from '@/lib/cn'

// Target contracts that expose PARTNER_CONTRACT_ROLE + grantRole/revokeRole,
// laid out per row and grouped by owning repo (no dropdown). addrKey maps into
// the resolved useAddress() contract bag. Group headings + contract labels are
// proper nouns → kept literal (not i18n'd), matching the rest of the panel.
const GROUPS = [
    {
        heading: 'ScratchCard',
        targets: [
            { key: 'ScratchCardPrizePool', label: 'ScratchCard PrizePool', addrKey: 'ScratchCardPrizePoolContractAddress', abi: ScratchCardPrizePoolABI },
            { key: 'ScratchCardNFT',       label: 'ScratchCard NFT',       addrKey: 'ScratchCardNFTContractAddress',       abi: ScratchCardNFTABI },
        ],
    },
    {
        heading: 'GreatLotto Core',
        targets: [
            { key: 'PrizePool',          label: 'GreatLotto PrizePool', addrKey: 'PrizePoolContractAddress',          abi: PrizePoolABI },
            { key: 'GreatLottoNFT',      label: 'GreatLotto NFT',       addrKey: 'GreatNftContractAddress',           abi: GreatLottoNFTABI },
            { key: 'InvestmentPosition', label: 'Investment Position',  addrKey: 'InvestmentPositionContractAddress', abi: InvestmentPositionABI },
        ],
    },
    {
        heading: 'Common',
        targets: [
            { key: 'SalesChannel',   label: 'Sales Channel',   addrKey: 'SalesChannelContractAddress', abi: SalesChannelABI },
            { key: 'GreatLottoCoin', label: 'GreatLotto Coin', addrKey: 'GreatCoinContractAddress',    abi: GreatLottoCoinABI },
        ],
    },
];

// One target contract → its own account input + grant/revoke buttons. Each row
// owns a usePartnerRole instance (hook called once per row, never in a loop) so
// its busy state is isolated from the other rows.
function PartnerRoleRow({ target, address }) {

    const t = useTranslations('Management.partnerRole');
    const accountEl = useRef(null);

    const { grantRole, revokeRole, isLoading, isPending } = usePartnerRole(address, target.abi);
    const busy = isLoading || isPending;

    const run = async (fn) => {
        const account = accountEl.current.value;
        if (!isAddress(account) || !address) return;
        const tx = await fn(account);
        if (tx) accountEl.current.value = '';
    };

    return (
        <div className="rounded-md border border-border-subtle bg-bg-base/40 p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-sm font-medium text-fg">{target.label}</span>
                <span className="font-mono text-xs break-all text-fg-secondary">
                    {t('target')}: {address || '—'}
                </span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
                <input
                    ref={accountEl}
                    type="text"
                    placeholder={t('accountPlaceholder')}
                    className={cn(inputField, 'flex-1')}
                />
                <WriteBtn action={() => run(grantRole)} isLoading={busy} disabled={!address} variant="primary" size="md" className="whitespace-nowrap">
                    {t('grant')}
                </WriteBtn>
                <WriteBtn action={() => run(revokeRole)} isLoading={busy} disabled={!address} variant="danger" size="md" className="whitespace-nowrap">
                    {t('revoke')}
                </WriteBtn>
            </div>
        </div>
    );
}

export default function PartnerRoleM() {

    const t = useTranslations('Management.partnerRole');
    const addresses = useAddress();

    return (
        <Card title={t('title')} subTitle="PARTNER_CONTRACT_ROLE">
            <div className="flex flex-col gap-4">
                <p className="text-xs text-fg-muted">
                    {t('caveat')}
                </p>
                {GROUPS.map((group) => (
                    <div key={group.heading} className="flex flex-col gap-2">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                            {group.heading}
                        </h4>
                        <div className="flex flex-col gap-2">
                            {group.targets.map((target) => (
                                <PartnerRoleRow
                                    key={target.key}
                                    target={target}
                                    address={addresses[target.addrKey]}
                                />
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        </Card>
    );
}
