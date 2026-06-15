
import { isAddressEqual, isAddress } from 'viem'
import { useChainId } from 'wagmi'
import AddressPackages from '@/launch/address.json'
import { CoinList, chains } from '@/launch/hooks/globalVars'

const EMPTY_PACKAGE = {
    payToken: {},
    contracts: {},
    entropy: { entropyAddress: '', entropyProvider: '' },
}

const safeIsAddressEqual = (a, b) => {
    if (!a || !b) return false;
    if (!isAddress(a) || !isAddress(b)) return false;
    return isAddressEqual(a, b);
}

export default function useAddress() {

    const chainId = useChainId()

    const addressPackage = AddressPackages[chainId] ?? EMPTY_PACKAGE
    const entropy = addressPackage.entropy ?? EMPTY_PACKAGE.entropy

    const _coinList = {
        'GLC': {
            ...CoinList.GLC,
            address: addressPackage.contracts.GreatCoinContractAddress
        },
    }

    Object.keys(CoinList).map((name)=>{
        if(addressPackage.payToken[name]){
            _coinList[name] = {
                ...CoinList[name],
                address: addressPackage.payToken[name]
            }
        }
    })

    const isGreatCoin = (addr) => safeIsAddressEqual(addr, addressPackage.contracts.GreatCoinContractAddress);

    return {
        chainName: chains[chainId],
        addressPackage,
        payToken: addressPackage.payToken,
        contracts: addressPackage.contracts,
        ...addressPackage.contracts,
        ...addressPackage.payToken,
        entropyAddress: entropy.entropyAddress,
        entropyProvider: entropy.entropyProvider,
        getApproveSpender: (name) => {
            if(isAddress(name)){
                if(isGreatCoin(name)){
                    return addressPackage.contracts.PrizePoolContractAddress;
                }else{
                    return addressPackage.contracts.GreatCoinContractAddress;
                }
            }else{
                if(name == 'GLC'){
                    return addressPackage.contracts.PrizePoolContractAddress;
                }else{
                    return addressPackage.contracts.GreatCoinContractAddress;
                }
            }
        },
        getTokenName: (addr) => {
            let tokenName;
            if(isGreatCoin(addr)){
                tokenName = 'GLC';
            }else{
                Object.keys(addressPackage.payToken).forEach((name)=>{
                    if(safeIsAddressEqual(addressPackage.payToken[name], addr)){
                        tokenName = name;
                    }
                })
            }
            return tokenName;
        },
        getTokenDecimals: (addr) => {
            let decimals;
            if(isGreatCoin(addr)){
                decimals = CoinList['GLC'].decimals;
            }else{
                Object.keys(addressPackage.payToken).forEach((name)=>{
                    if(safeIsAddressEqual(addressPackage.payToken[name], addr)){
                        decimals = CoinList[name].decimals;
                    }
                })
            }
            return decimals;
        },
        CoinList: _coinList
    }

}
