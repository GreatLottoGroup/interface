import { useAccount } from 'wagmi'

import GreatCoinABI from '@/abi/GreatLottoCoin'
import useWrite  from '@/launch/hooks/write';
import useCoin  from '@/launch/hooks/coin';
import useStableApi from '@/launch/hooks/useStableApi'

export default function useGreatLottoCoin(coinAddr) {

    const { address: accountAddress } = useAccount()
    const { write, error, isLoading, isSuccess, isPending, isConfirm} = useWrite();
    const coin = useCoin(coinAddr);

    const withdraw = async (token, amount) => {
        let [tx, ] = await write({
            account: accountAddress,
            address: coinAddr,
            abi: GreatCoinABI,
            functionName: 'withdraw',
            args: [token, amount],
        })
        return tx;
    }

    const recover = async () => {
        let [tx, ] = await write({
            account: accountAddress,
            address: coinAddr,
            abi: GreatCoinABI,
            functionName: 'recover'
        })
        return tx;
    }

    return useStableApi({
        withdraw,
        recover,

        ...coin,

        error,
        isLoading,
        isSuccess,
        isPending,
        isConfirm,
    })


}
