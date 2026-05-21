'use client';

import DaoManagement from './components/daoM'
import CoinManagement from './components/coinM'
import GreatCoin from '@/launch/lottery/explore/components/greatCoin'
import NftManagement from './components/nftM'
import ChannelList from '@/launch/channel/components/channelList'
import RewardManagement from './components/rewardM'
import GovCoinManagement from './components/govCoinM'

export default function Management() {
    return (
        <div className="py-2 flex flex-col gap-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="flex flex-col gap-4">
                    <DaoManagement />
                    <NftManagement />
                    <GreatCoin title="GreatLotto Coin Recover" isEth={false}>
                        <CoinManagement />
                    </GreatCoin>
                    <GreatCoin title="GreatLotto Eth Coin Recover" isEth={true}>
                        <CoinManagement />
                    </GreatCoin>
                </div>
                <div className="flex flex-col gap-4">
                    <RewardManagement />
                    <GovCoinManagement />
                </div>
            </div>
            <ChannelList hasActions={true} />
        </div>
    );
}
