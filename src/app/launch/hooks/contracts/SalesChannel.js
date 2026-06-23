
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

    const getChannelByAddr = async (addr) => {
        let data = await readContract(config, {
            address: SalesChannelContractAddress,
            abi: SalesChannelABI,
            functionName: 'getChannelByAddr',
            args:[addr || accountAddress]
        })
        return data;
    }

    const getChannelById = async (id) => {
        let data = await readContract(config, {
            address: SalesChannelContractAddress,
            abi: SalesChannelABI,
            functionName: 'getChannelById',
            args:[id]
        })
        return data;
    }

    const getChannelCount = async () => {
        let data = await readContract(config, {
            address: SalesChannelContractAddress,
            abi: SalesChannelABI,
            functionName: 'getChannelCount'
        })
        return data;
    }

    // 分页批量读取渠道（按 chnId 升序，单页最大 20）
    const getChannelsPaged = async (startId, count) => {
        let data = await readContract(config, {
            address: SalesChannelContractAddress,
            abi: SalesChannelABI,
            functionName: 'getChannelsPaged',
            args: [startId, count]
        })
        return data;
    }

    // 某渠道当前待提取分润
    const pendingOf = async (chnId) => {
        let data = await readContract(config, {
            address: SalesChannelContractAddress,
            abi: SalesChannelABI,
            functionName: 'pendingOf',
            args: [chnId]
        })
        return data;
    }

    // 某渠道历史累计入账分润（含已提）
    const accruedOf = async (chnId) => {
        let data = await readContract(config, {
            address: SalesChannelContractAddress,
            abi: SalesChannelABI,
            functionName: 'accruedOf',
            args: [chnId]
        })
        return data;
    }

    // 某渠道历史累计已提分润
    const withdrawnOf = async (chnId) => {
        let data = await readContract(config, {
            address: SalesChannelContractAddress,
            abi: SalesChannelABI,
            functionName: 'withdrawnOf',
            args: [chnId]
        })
        return data;
    }

    // 平台全局累计入账分润总额
    const totalAccrued = async () => {
        let data = await readContract(config, {
            address: SalesChannelContractAddress,
            abi: SalesChannelABI,
            functionName: 'totalAccrued'
        })
        return data;
    }

    // 平台全局累计已提分润总额
    const totalWithdrawn = async () => {
        let data = await readContract(config, {
            address: SalesChannelContractAddress,
            abi: SalesChannelABI,
            functionName: 'totalWithdrawn'
        })
        return data;
    }

    const registerChannel = async (name) => {
        
        let [tx, ] = await write({
            account: accountAddress,
            address: SalesChannelContractAddress,
            abi: SalesChannelABI,
            functionName: 'registerChannel',
            args: [name, await getDeadline()],
        })

        return tx;
    }

    const changeChannelName = async (name) => {
        
        let [tx, ] = await write({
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

        let [tx, ] = await write({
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