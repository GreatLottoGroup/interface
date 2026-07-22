'use client';

import { useChainId } from 'wagmi';
import { useTranslations } from 'next-intl';

import useAddress from '@/launch/hooks/address';
import GreatCoin from '@/launch/components/greatCoin';
import CoinManagement from '../components/coinM';
import MintCoinBase from '../minttestcoin/components/mintCoinBase';

const TEST_CHAINS = [31337, 84532, 421614, 11155420, 1301];

export default function Page() {
    const chainId = useChainId();
    const t = useTranslations('Management.coinRecover');
    const { GreatCoinContractAddress } = useAddress();
    const isTestChain = TEST_CHAINS.includes(Number(chainId));
    return (
        <div className="py-2 flex flex-col gap-4">
            <GreatCoin title={t('cardTitle')}><CoinManagement /></GreatCoin>
            {isTestChain && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <MintCoinBase coinAddress={GreatCoinContractAddress} coinName="GreatLottoCoin" />
                </div>
            )}
        </div>
    );
}
