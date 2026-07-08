import { useAccount, useChainId, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'
import { useQueryClient } from '@tanstack/react-query'

import useAddress from '@/launch/hooks/address'
import SalesVaultABI from '@/abi/SalesVault.json'
import useWrite from '@/launch/hooks/write'
import useStableApi from '@/launch/hooks/useStableApi'
import { readKey, readKeyPrefix } from '@/launch/hooks/contracts/queryKeys'

export default function useSalesVault() {
    const config = useConfig();
    const chainId = useChainId();
    const queryClient = useQueryClient();
    const { address: accountAddress } = useAccount();
    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite();
    const { SalesVaultContractAddress } = useAddress();

    // 统一只读 helper — 经 React Query 缓存（cache-contract-reads-react-query, design D1）
    const read = (functionName, args = []) => queryClient.fetchQuery({
        queryKey: readKey({ chainId, address: SalesVaultContractAddress, functionName, args }),
        queryFn: () => readContract(config, {
            address: SalesVaultContractAddress, abi: SalesVaultABI, functionName, args,
        }),
    });

    // 精准失效单元（design D2）：deposit/mint/redeem/adminMint 改变本金库 shares/assets 读取。
    const invalidateContractReads = () =>
        queryClient.invalidateQueries({ queryKey: readKeyPrefix({ chainId, address: SalesVaultContractAddress }) });

    const sharesOf      = (owner) => read('balanceOf', [owner || accountAddress]);
    const totalSupply   = () => read('totalSupply');
    const totalAssets   = () => read('totalAssets');
    const convertToAssets = (shares) => read('convertToAssets', [shares]);
    const previewRedeem = (shares) => read('previewRedeem', [shares]);
    const maxMint       = (addr) => read('maxMint', [addr || accountAddress]);
    const maxDeposit    = (addr) => read('maxDeposit', [addr || accountAddress]);
    const assetAddress  = () => read('asset');

    const deposit = async (assets, receiver) => {
        const [tx] = await write({
            account: accountAddress, address: SalesVaultContractAddress, abi: SalesVaultABI,
            functionName: 'deposit', args: [assets, receiver || accountAddress],
        });
        if (tx) await invalidateContractReads();
        return tx;
    };
    const mintShares = async (shares, receiver) => {
        const [tx] = await write({
            account: accountAddress, address: SalesVaultContractAddress, abi: SalesVaultABI,
            functionName: 'mint', args: [shares, receiver || accountAddress],
        });
        if (tx) await invalidateContractReads();
        return tx;
    };
    const redeem = async (shares, receiver, owner) => {
        const [tx] = await write({
            account: accountAddress, address: SalesVaultContractAddress, abi: SalesVaultABI,
            functionName: 'redeem', args: [shares, receiver || accountAddress, owner || accountAddress],
        });
        if (tx) await invalidateContractReads();
        return tx;
    };

    // ============ Admin (DEFAULT_ADMIN_ROLE) ============

    /** adminMint(uint256 shares, address receiver) — top up the vault by minting shares. */
    const adminMint = async (shares, receiver) => {
        const [tx] = await write({
            account: accountAddress, address: SalesVaultContractAddress, abi: SalesVaultABI,
            functionName: 'adminMint', args: [shares, receiver || accountAddress],
        });
        if (tx) await invalidateContractReads();
        return tx;
    };

    return useStableApi({
        SalesVaultContractAddress,
        sharesOf, totalSupply, totalAssets, convertToAssets, previewRedeem, maxMint, maxDeposit, assetAddress,
        deposit, mintShares, redeem, adminMint,
        error, isLoading, isSuccess, isPending, isConfirm,
    });
}
