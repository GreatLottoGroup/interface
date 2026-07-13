'use client';

import { useRef, useState } from 'react'
import { isAddress, isAddressEqual } from 'viem'
import { useAccount } from 'wagmi'
import { useTranslations } from 'next-intl'

import useAddress from '@/launch/hooks/address'
import useAdminRole from '@/launch/hooks/contracts/useAdminRole'
import { OwnerAddress } from '@/launch/hooks/globalVars'

import GreatLottoABI from '@/abi/GreatLotto.json'
import GreatLottoNFTABI from '@/abi/GreatLottoNFT.json'
import PrizePoolABI from '@/abi/PrizePool.json'
import ScratchCardABI from '@/abi/ScratchCard.json'
import ScratchCardNFTABI from '@/abi/ScratchCardNFT.json'
import ScratchCardPrizePoolABI from '@/abi/ScratchCardPrizePool.json'
import GreatLottoCoinABI from '@/abi/GreatLottoCoin.json'
import SalesChannelABI from '@/abi/SalesChannel.json'
import SalesVaultABI from '@/abi/SalesVault.json'
import InvestmentPositionABI from '@/abi/InvestmentPosition.json'

import Card from '@/launch/components/card'
import WriteBtn from '@/launch/components/writeBtn'
import { inputField } from '@/launch/components/inputStyles'
import { cn } from '@/lib/cn'

// Every top-level contract holds DEFAULT_ADMIN_ROLE (it is the role-admin for all
// other roles). One entry per contract, grouped by product. grantRole for
// DEFAULT_ADMIN_ROLE accepts EOAs/multisigs on all of them (AccessControlPartnerContract
// only restricts PARTNER_CONTRACT_ROLE to contracts), so no per-row distinction is needed.
// Proper nouns (product / contract labels) are kept literal.
const ADMIN_CONTRACTS = [
    { product: 'ScratchCard',     key: 'sc',      label: 'ScratchCard',           addrKey: 'ScratchCardContractAddress',          abi: ScratchCardABI },
    { product: 'ScratchCard',     key: 'sc-nft',  label: 'ScratchCard NFT',       addrKey: 'ScratchCardNFTContractAddress',       abi: ScratchCardNFTABI },
    { product: 'ScratchCard',     key: 'sc-pool', label: 'ScratchCard PrizePool', addrKey: 'ScratchCardPrizePoolContractAddress', abi: ScratchCardPrizePoolABI },
    { product: 'GreatLotto Core', key: 'gl',      label: 'GreatLotto',            addrKey: 'GreatLottoContractAddress',           abi: GreatLottoABI },
    { product: 'GreatLotto Core', key: 'gl-nft',  label: 'GreatLotto NFT',        addrKey: 'GreatNftContractAddress',             abi: GreatLottoNFTABI },
    { product: 'GreatLotto Core', key: 'gl-pool', label: 'GreatLotto PrizePool',  addrKey: 'PrizePoolContractAddress',            abi: PrizePoolABI },
    { product: 'GreatLotto Core', key: 'inv',     label: 'Investment Position',   addrKey: 'InvestmentPositionContractAddress',    abi: InvestmentPositionABI },
    { product: 'Shared',          key: 'glc',     label: 'GreatLotto Coin (GLC)', addrKey: 'GreatCoinContractAddress',            abi: GreatLottoCoinABI },
    { product: 'Shared',          key: 'channel', label: 'Sales Channel',         addrKey: 'SalesChannelContractAddress',          abi: SalesChannelABI },
    { product: 'Shared',          key: 'vault',   label: 'Sales Vault',           addrKey: 'SalesVaultContractAddress',            abi: SalesVaultABI },
];

// One contract → grant/revoke DEFAULT_ADMIN_ROLE ON `contractAddress`. The status
// line reflects hasRole(DEFAULT_ADMIN_ROLE, currentAdmin) for the known owner: it
// flips to "not held" after that admin is revoked, confirming the revoke landed.
// Check runs an on-demand hasRole for the typed address (verify-before-revoke).
// Each row owns one useAdminRole instance (never in a loop) so busy/authorized
// state is isolated.
function AdminRoleRow({ contract, contractAddress, currentAdmin }) {

    const t = useTranslations('Management.adminRole');
    const accountEl = useRef(null);
    const { address: connectedAccount } = useAccount();

    const {
        grantRole, revokeRole, hasRole, isLoading, isPending,
        authorized, authorizedAccount, checkingAuthorization,
    } = useAdminRole(contractAddress, contract.abi, { watchAccount: currentAdmin });
    const busy = isLoading || isPending;

    const [candidate, setCandidate] = useState(null); // null | true | false — Check result

    const readAccount = () => {
        const account = accountEl.current?.value;
        return isAddress(account) && contractAddress ? account : null;
    };

    const runGrant = async () => {
        const account = readAccount();
        if (!account) return;
        await grantRole(account);
    };

    const runRevoke = async () => {
        const account = readAccount();
        if (!account) return;
        const removingCurrent =
            (connectedAccount && isAddressEqual(account, connectedAccount)) ||
            (currentAdmin && isAddress(currentAdmin) && isAddressEqual(account, currentAdmin));
        if (removingCurrent && !window.confirm(t('confirmRevoke'))) return;
        await revokeRole(account);
    };

    const runCheck = async () => {
        const account = readAccount();
        if (!account) { setCandidate(null); return; }
        setCandidate(await hasRole(account));
    };

    return (
        <div className="bg-bg-base/40 p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-sm font-medium text-fg">{contract.label}</span>
                <span className="font-mono text-[11px] break-all text-fg-muted">
                    {t('onContract')}: {contractAddress || '—'}
                </span>
            </div>
            <div className="font-mono text-xs break-all text-fg-secondary">
                {t('currentAdmin')}:{' '}
                {checkingAuthorization
                    ? '…'
                    : (authorized && authorizedAccount
                        ? `${authorizedAccount} — ${t('adminHeld')}`
                        : t('adminNotHeld'))}
            </div>
            {candidate !== null && (
                <div className={cn('text-xs', candidate ? 'text-fg' : 'text-fg-muted')}>
                    {candidate ? t('candidateHolds') : t('candidateMissing')}
                </div>
            )}
            <div className="flex flex-col sm:flex-row gap-2">
                <input
                    ref={accountEl}
                    type="text"
                    defaultValue=""
                    placeholder={t('accountPlaceholder')}
                    className={cn(inputField, 'flex-1')}
                    onChange={() => setCandidate(null)}
                />
                <WriteBtn action={runGrant} isLoading={busy} disabled={!contractAddress} variant="primary" size="md" className="whitespace-nowrap">
                    {t('grant')}
                </WriteBtn>
                <WriteBtn action={runCheck} isLoading={busy} disabled={!contractAddress} variant="secondary" size="md" className="whitespace-nowrap">
                    {t('check')}
                </WriteBtn>
                <WriteBtn action={runRevoke} isLoading={busy} disabled={!contractAddress} variant="danger" size="md" className="whitespace-nowrap">
                    {t('revoke')}
                </WriteBtn>
            </div>
        </div>
    );
}

export default function AdminRoleM() {

    const t = useTranslations('Management.adminRole');
    const addresses = useAddress();
    const currentAdmin = OwnerAddress;

    // Fold ADMIN_CONTRACTS into ordered product sections (preserving first-seen order)
    // so each product renders once as an outer heading over its contract rows.
    const sections = [];
    for (const contract of ADMIN_CONTRACTS) {
        let section = sections.find((s) => s.product === contract.product);
        if (!section) { section = { product: contract.product, contracts: [] }; sections.push(section); }
        section.contracts.push(contract);
    }

    return (
        <Card title={t('title')} subTitle="DEFAULT_ADMIN_ROLE">
            <div className="flex flex-col gap-5">
                <p className="text-xs text-fg-muted">{t('caveat')}</p>
                {sections.map((section) => (
                    <div key={section.product} className="flex flex-col gap-3">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                            {section.product}
                        </h4>
                        <div className="flex flex-col gap-2">
                            {section.contracts.map((contract) => (
                                <AdminRoleRow
                                    key={`${contract.key}:${currentAdmin || ''}`}
                                    contract={contract}
                                    contractAddress={addresses[contract.addrKey]}
                                    currentAdmin={currentAdmin}
                                />
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        </Card>
    );
}
