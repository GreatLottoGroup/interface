'use client';

import { useChainId } from 'wagmi'
import { useTranslations } from 'next-intl'

import BenefitRateM from './components/benefitRateM'
import NftSvgM from './components/nftSvgM'
import EntropyM from './components/entropyM'
import VaultM from './components/vaultM'
import PartnerRoleM from './components/partnerRoleM'
import CoinManagement from './components/coinM'
import GreatCoin from '@/launch/lottery/explore/components/greatCoin'
import ChannelList from '@/launch/channel/components/channelList'
import MintTestCoin from './minttestcoin/page'

// 阶段 G（admin 重写）：管理面板对齐实际 onlyRole(DEFAULT_ADMIN_ROLE) 函数，
// 按合约分组。测试链 GLC mint/burn 仅在测试链显示。
const TEST_CHAINS = [31337, 84532, 421614];

export default function Management() {
    const chainId = useChainId();
    const t = useTranslations('Management.coinRecover');
    const isTestChain = TEST_CHAINS.includes(Number(chainId));

    return (
        <div className="py-2 flex flex-col gap-4">
            <BenefitRateM />
            <NftSvgM />
            <EntropyM />
            <VaultM />
            <PartnerRoleM />
            <GreatCoin title={t('cardTitle')}>
                <CoinManagement />
            </GreatCoin>
            <ChannelList hasActions={true} />
            {isTestChain && <MintTestCoin />}
        </div>
    );
}
