'use client';

import useAddress from '@/launch/hooks/address'
import MintCoinBase from './components/mintCoinBase'

export default function MintTestCoin() {

    const { GreatCoinContractAddress, GreatEthContractAddress } = useAddress();

    return (
        <div className="py-2 grid grid-cols-1 lg:grid-cols-2 gap-4">
            <MintCoinBase coinAddress={GreatCoinContractAddress} coinName="GreatLottoCoin" />
            <MintCoinBase coinAddress={GreatEthContractAddress}  coinName="GreatLottoEth" />
        </div>
    );
}
