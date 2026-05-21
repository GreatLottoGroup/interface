'use client';

import useGreatLottoCoinBase from '@/launch/hooks/contracts/base/GreatLottoCoinBase'
import useAddress from '@/launch/hooks/address'
import WriteBtn from '@/launch/components/writeBtn'
import { Button } from '@/components/ui/button'

export default function CoinManagement({ isEth, coinTotal, baseCoinTotalBalance }) {

    const { GreatCoinContractAddress, GreatEthContractAddress } = useAddress();
    const coinAddr = isEth ? GreatEthContractAddress : GreatCoinContractAddress;

    const { recover, isLoading, isPending } = useGreatLottoCoinBase(coinAddr);

    const recoverExecute = async () => {
        await recover();
    };

    if (coinTotal < baseCoinTotalBalance) {
        return (
            <div className="mt-3">
                <WriteBtn
                    action={recoverExecute}
                    isLoading={isLoading || isPending}
                    variant="primary"
                    size="md"
                >
                    Recover
                </WriteBtn>
            </div>
        );
    }

    return (
        <div className="mt-3">
            <Button variant="ghost" size="md" disabled>
                No Recover Needed
            </Button>
        </div>
    );
}
