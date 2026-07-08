
import { useAccount, useChainId, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'
import { useQueryClient } from '@tanstack/react-query'
import  useWrite  from '@/launch/hooks/write';
import useStableApi from '@/launch/hooks/useStableApi'

import useAddress from "@/launch/hooks/address"
import useDeadline from '@/launch/hooks/deadline'

import { readKey, readKeyPrefix } from '@/launch/hooks/contracts/queryKeys'
import SalesChannelABI from '@/abi/SalesChannel.json'

export default function useSalesChannel() {

    const config = useConfig();
    const chainId = useChainId();
    const queryClient = useQueryClient();
    const { address: accountAddress } = useAccount()
    const { SalesChannelContractAddress } = useAddress();
    const { getDeadline } = useDeadline();

    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite()

    // 统一只读 helper — 经 React Query 缓存（cache-contract-reads-react-query, design D1）
    const read = (functionName, args = []) => queryClient.fetchQuery({
        queryKey: readKey({ chainId, address: SalesChannelContractAddress, functionName, args }),
        queryFn: () => readContract(config, {
            address: SalesChannelContractAddress, abi: SalesChannelABI, functionName, args,
        }),
    });

    // 精准失效单元（design D2）：register/changeName/withdraw 改变本合约读取。
    const invalidateContractReads = () =>
        queryClient.invalidateQueries({ queryKey: readKeyPrefix({ chainId, address: SalesChannelContractAddress }) });

    // ---- reads ----

    // (id, name) —— 2 值，无 status
    const getChannelByAddr = (addr) => read('getChannelByAddr', [addr || accountAddress]);

    // (chn, name) —— 2 值，无 status
    const getChannelById = (id) => read('getChannelById', [id]);

    const getChannelCount = () => read('getChannelCount');

    // 分页批量读取渠道（按 chnId 升序，单页最大 20）—— ChannelInfo[] { id, chn, name }
    const getChannelsPaged = (startId, count) => read('getChannelsPaged', [startId, count]);

    // 某渠道当前待提取分润
    const pendingOf = (chnId) => read('pendingOf', [chnId]);

    // 某渠道历史累计入账分润（含已提）
    const accruedOf = (chnId) => read('accruedOf', [chnId]);

    // 某渠道历史累计已提分润
    const withdrawnOf = (chnId) => read('withdrawnOf', [chnId]);

    // 平台全局累计入账分润总额
    const totalAccrued = () => read('totalAccrued');

    // 平台全局累计已提分润总额
    const totalWithdrawn = () => read('totalWithdrawn');

    // ---- writes ----

    const registerChannel = async (name) => {
        const [tx] = await write({
            account: accountAddress,
            address: SalesChannelContractAddress,
            abi: SalesChannelABI,
            functionName: 'registerChannel',
            args: [name, await getDeadline()],
        })
        if (tx) await invalidateContractReads();
        return tx;
    }

    const changeChannelName = async (name) => {
        const [tx] = await write({
            account: accountAddress,
            address: SalesChannelContractAddress,
            abi: SalesChannelABI,
            functionName: 'changeChannelName',
            args: [name, await getDeadline()],
        })
        if (tx) await invalidateContractReads();
        return tx;
    }

    // 渠道方自提累计分润（提到调用方自己，无参）
    const withdraw = async () => {
        const [tx] = await write({
            account: accountAddress,
            address: SalesChannelContractAddress,
            abi: SalesChannelABI,
            functionName: 'withdraw',
            args: [],
        })
        if (tx) await invalidateContractReads();
        return tx;
    }

    return useStableApi({

        getChannelByAddr,
        getChannelById,
        getChannelCount,
        getChannelsPaged,
        registerChannel,
        changeChannelName,
        withdraw,
        pendingOf,
        accruedOf,
        withdrawnOf,
        totalAccrued,
        totalWithdrawn,

        error,
        isLoading,
        isSuccess,

        isPending,
        isConfirm,

    })


}
