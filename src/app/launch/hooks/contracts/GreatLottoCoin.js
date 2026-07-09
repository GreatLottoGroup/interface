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

    // 测试环境水龙头：铸造 GLC 给指定地址。合约侧 mintFor 仅存在于 GreatLottoCoinTest
    // 且 onlyRole(DEFAULT_ADMIN_ROLE)，因此调用方须为部署者/管理员（本地链默认账户即是）；
    // 非管理员调用会 revert 并由 useWrite 弹错误 toast。生产 GLC 无此函数，仅测试链暴露入口。
    const mintFor = async (recipient, amount) => {
        let [tx, ] = await write({
            account: accountAddress,
            address: coinAddr,
            abi: GreatCoinABI,
            functionName: 'mintFor',
            args: [recipient, amount],
        })
        return tx;
    }

    return useStableApi({
        withdraw,
        recover,
        mintFor,

        ...coin,

        error,
        isLoading,
        isSuccess,
        isPending,
        isConfirm,
    })


}
