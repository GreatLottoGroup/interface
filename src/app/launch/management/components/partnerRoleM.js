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

// PARTNER_CONTRACT_ROLE authorization graph, derived from the two Local ignition
// modules (ScratchCard/ignition/modules/ScratchCardLocal.js and
// GreatLottoCore/ignition/modules/GreatLottoCoreLocal.js). Grouped by the GRANTEE
// — the PARTNER contract that RECEIVES the role (partnerKey → its address); each
// `holders` entry is one contract that must grant PARTNER to that grantee (i.e.
// the contract grantRole is called ON, so we need its addrKey + abi). `product`
// is the outer section. The two distinct PrizePool deployments (ScratchCard vs
// Core) stay separate via their addrKey. All grants are one-directional. Proper
// nouns (product / contract labels) are kept literal, matching the rest of the panel.
const LINKS = [
    {
        product: 'ScratchCard',
        partnerLabel: 'ScratchCard PrizePool',
        partnerKey: 'ScratchCardPrizePoolContractAddress',
        holders: [
            { key: 'sc-pool-glc', label: 'GreatLotto Coin (GLC)', addrKey: 'GreatCoinContractAddress',   abi: GreatLottoCoinABI },
            { key: 'sc-pool-ch',  label: 'Sales Channel',         addrKey: 'SalesChannelContractAddress', abi: SalesChannelABI },
        ],
    },
    {
        product: 'ScratchCard',
        partnerLabel: 'ScratchCard',
        partnerKey: 'ScratchCardContractAddress',
        holders: [
            { key: 'sc-nft',  label: 'ScratchCard NFT',       addrKey: 'ScratchCardNFTContractAddress',       abi: ScratchCardNFTABI },
            { key: 'sc-pool', label: 'ScratchCard PrizePool',  addrKey: 'ScratchCardPrizePoolContractAddress', abi: ScratchCardPrizePoolABI },
        ],
    },
    {
        product: 'GreatLotto Core',
        partnerLabel: 'GreatLotto PrizePool',
        partnerKey: 'PrizePoolContractAddress',
        holders: [
            { key: 'gl-pool-glc', label: 'GreatLotto Coin (GLC)', addrKey: 'GreatCoinContractAddress',          abi: GreatLottoCoinABI },
            { key: 'gl-pool-inv', label: 'Investment Position',   addrKey: 'InvestmentPositionContractAddress', abi: InvestmentPositionABI },
            { key: 'gl-pool-ch',  label: 'Sales Channel',         addrKey: 'SalesChannelContractAddress',       abi: SalesChannelABI },
        ],
    },
    {
        product: 'GreatLotto Core',
        partnerLabel: 'GreatLotto',
        partnerKey: 'GreatLottoContractAddress',
        holders: [
            { key: 'gl-pool', label: 'GreatLotto PrizePool', addrKey: 'PrizePoolContractAddress', abi: PrizePoolABI },
            { key: 'gl-nft',  label: 'GreatLotto NFT',       addrKey: 'GreatNftContractAddress',  abi: GreatLottoNFTABI },
        ],
    },
];

// One authorization edge → grant/revoke PARTNER_CONTRACT_ROLE ON `holderAddress`.
// The account input is prefilled with the known grantee (`partnerAddress`) but
// stays editable. The "authorized PARTNER" line reflects the on-chain
// hasRole(role, partnerAddress) for this edge: empty (—) until granted, then the
// partner address. Each row owns one usePartnerRole instance (never in a loop) so
// its busy/authorized state is isolated.
function PartnerRoleRow({ holder, holderAddress, partnerAddress }) {

    const t = useTranslations('Management.partnerRole');
    const accountEl = useRef(null);

    const {
        grantRole, revokeRole, isLoading, isPending,
        authorized, authorizedAccount, checkingAuthorization,
    } = usePartnerRole(holderAddress, holder.abi, { watchAccount: partnerAddress });
    const busy = isLoading || isPending;

    const run = async (fn) => {
        const account = accountEl.current.value;
        if (!isAddress(account) || !holderAddress) return;
        const tx = await fn(account);
        // reset back to the known partner (not blank) so the row stays prefilled
        if (tx && accountEl.current) accountEl.current.value = partnerAddress || '';
    };

    return (
        <div className="bg-bg-base/40 p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-sm font-medium text-fg">{holder.label}</span>
                <span className="font-mono text-[11px] break-all text-fg-muted">
                    {t('onContract')}: {holderAddress || '—'}
                </span>
            </div>
            <div className="font-mono text-xs break-all text-fg-secondary">
                {t('authorizedPartner')}:{' '}
                {checkingAuthorization
                    ? '…'
                    : (authorized && authorizedAccount ? authorizedAccount : t('notAuthorized'))}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
                <input
                    ref={accountEl}
                    type="text"
                    defaultValue={partnerAddress || ''}
                    placeholder={t('accountPlaceholder')}
                    className={cn(inputField, 'flex-1')}
                />
                <WriteBtn action={() => run(grantRole)} isLoading={busy} disabled={!holderAddress} variant="primary" size="md" className="whitespace-nowrap">
                    {t('grant')}
                </WriteBtn>
                <WriteBtn action={() => run(revokeRole)} isLoading={busy} disabled={!holderAddress} variant="danger" size="md" className="whitespace-nowrap">
                    {t('revoke')}
                </WriteBtn>
            </div>
        </div>
    );
}

export default function PartnerRoleM() {

    const t = useTranslations('Management.partnerRole');
    const addresses = useAddress();

    // Fold LINKS into ordered product sections (preserving first-seen order) so
    // each product renders once as an outer heading over its grantee groups.
    const sections = [];
    for (const group of LINKS) {
        let section = sections.find((s) => s.product === group.product);
        if (!section) { section = { product: group.product, groups: [] }; sections.push(section); }
        section.groups.push(group);
    }

    return (
        <Card title={t('title')} subTitle="PARTNER_CONTRACT_ROLE">
            <div className="flex flex-col gap-5">
                <p className="text-xs text-fg-muted">{t('caveat')}</p>
                {sections.map((section) => (
                    <div key={section.product} className="flex flex-col gap-3">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                            {section.product}
                        </h4>
                        {section.groups.map((group) => {
                            const partnerAddress = addresses[group.partnerKey];
                            return (
                                <div key={group.partnerKey} className="flex flex-col gap-2 rounded-lg border border-border-subtle p-3">
                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                        <span className="text-sm font-semibold text-fg">{group.partnerLabel}</span>
                                        <span className="font-mono text-xs break-all text-fg-secondary">
                                            {t('partner')}: {partnerAddress || '—'}
                                        </span>
                                    </div>
                                    <div className="flex flex-col gap-2">
                                        {group.holders.map((holder) => (
                                            <PartnerRoleRow
                                                key={`${holder.key}:${partnerAddress || ''}`}
                                                holder={holder}
                                                holderAddress={addresses[holder.addrKey]}
                                                partnerAddress={partnerAddress}
                                            />
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ))}
            </div>
        </Card>
    );
}
