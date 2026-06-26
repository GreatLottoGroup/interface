import { useAccount, useConfig } from 'wagmi'
import { readContract } from 'wagmi/actions'

import useAddress from '@/launch/hooks/address'
import SalesVaultABI from '@/abi/SalesVault.json'
import useWrite from '@/launch/hooks/write'

export default function useSalesVault() {
    const config = useConfig();
    const { address: accountAddress } = useAccount();
    const { write, error, isLoading, isSuccess, isPending, isConfirm } = useWrite();
    const { SalesVaultContractAddress } = useAddress();

    const read = (functionName, args = []) => readContract(config, {
        address: SalesVaultContractAddress, abi: SalesVaultABI, functionName, args,
    });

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
        return tx;
    };
    const mintShares = async (shares, receiver) => {
        const [tx] = await write({
            account: accountAddress, address: SalesVaultContractAddress, abi: SalesVaultABI,
            functionName: 'mint', args: [shares, receiver || accountAddress],
        });
        return tx;
    };
    const redeem = async (shares, receiver, owner) => {
        const [tx] = await write({
            account: accountAddress, address: SalesVaultContractAddress, abi: SalesVaultABI,
            functionName: 'redeem', args: [shares, receiver || accountAddress, owner || accountAddress],
        });
        return tx;
    };

    // ============ Admin (DEFAULT_ADMIN_ROLE) ============

    /** adminMint(uint256 shares, address receiver) — top up the vault by minting shares. */
    const adminMint = async (shares, receiver) => {
        const [tx] = await write({
            account: accountAddress, address: SalesVaultContractAddress, abi: SalesVaultABI,
            functionName: 'adminMint', args: [shares, receiver || accountAddress],
        });
        return tx;
    };

    return {
        SalesVaultContractAddress,
        sharesOf, totalSupply, totalAssets, convertToAssets, previewRedeem, maxMint, maxDeposit, assetAddress,
        deposit, mintShares, redeem, adminMint,
        error, isLoading, isSuccess, isPending, isConfirm,
    };
}
