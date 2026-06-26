
import { useAccount, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'
import  useWrite  from '@/launch/hooks/write';

import useAddress from "@/launch/hooks/address"
import useDeadline from '@/launch/hooks/deadline'

import SalesChannelABI from '@/abi/SalesChannel.json'

export default function useSalesChannel() {

    const config = useConfig();
    const { address: accountAddress } = useAccount()
    const { SalesChannelContractAddress } = useAddress();
    const { getDeadline } = useDeadline();

    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite()

    // 统一只读调用 helper
    const read = (functionName, args = []) => readContract(config, {
        address: SalesChannelContractAddress,
        abi: SalesChannelABI,
        functionName,
        args,
    });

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
        return tx;
    }

    return {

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

    }


}
