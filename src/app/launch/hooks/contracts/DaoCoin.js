

import { useAccount, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'

import { DaoCoinMaxSupply } from '@/launch/hooks/globalVars'
import useAddress from "@/launch/hooks/address"

import DaoCoinABI from '@/abi/DAOCoin.json'
import useBeneficiaryBase from './base/BeneficiaryBase'
import useWrite  from '@/launch/hooks/write';
import useCoin  from '@/launch/hooks/coin';

export default function useDaoCoin() {

    const { address: accountAddress } = useAccount()
    const { DaoCoinContractAddress } = useAddress();

    const config = useConfig();
    const beneficiaryBase = useBeneficiaryBase(DaoCoinContractAddress, DaoCoinMaxSupply)
    const { write, error, isLoading, isSuccess, isPending, isConfirm} = useWrite()
    const coin = useCoin(DaoCoinContractAddress);

    const mint = async (account, amount) => {
        let [tx, ] = await write({
            account: accountAddress,
            address: DaoCoinContractAddress,
            abi: DaoCoinABI,
            functionName: 'mint',
            args: [account, amount],
        })
        return tx;
    }

    // 合约 mintToUser 内: shares = assets * 10**decimals() / coinPrice（decimals=18）。
    // 合约不再提供 shares 预览函数，故读 coinPrice 后在客户端复刻同一公式。
    const getMintShares = async (assets) => {
        let price = await getInitialPrice();
        if (!price || price === 0n) return 0n;
        return BigInt(assets) * 10n ** 18n / price;
    }

    const getInitialPrice = async () => {
        let data = await readContract(config, {
            address: DaoCoinContractAddress,
            abi: DaoCoinABI,
            functionName: 'coinPrice'
        })
        return data;
    }

    const changeInitialPrice = async (price) => {
        let [tx, ] = await write({
            account: accountAddress,
            address: DaoCoinContractAddress,
            abi: DaoCoinABI,
            functionName: 'changePrice',
            args: [price],
        })
        return tx;
    }

    return {
        mint, 
        getMintShares,
        changeInitialPrice,
        getInitialPrice,

        ...beneficiaryBase,
        
        ...coin,

        error,
        isLoading,
        isSuccess,
        isPending,
        isConfirm,

    }


}