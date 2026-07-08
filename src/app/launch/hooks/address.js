
import { isAddressEqual, isAddress } from 'viem'
import { useChainId } from 'wagmi'
import AddressPackages from '@/launch/address.json'
import { CoinList, chains } from '@/launch/hooks/globalVars'

const EMPTY_PACKAGE = {
    payToken: {},
    contracts: {},
    entropy: { entropyAddress: '', entropyProvider: '' },
}

// The only chain the E2E address override is allowed to touch (local hardhat/anvil).
const LOCAL_CHAIN_ID = 31337

const safeIsAddressEqual = (a, b) => {
    if (!a || !b) return false;
    if (!isAddress(a) || !isAddress(b)) return false;
    return isAddressEqual(a, b);
}

export default function useAddress() {

    const chainId = useChainId()

    const staticPackage = AddressPackages[chainId] ?? EMPTY_PACKAGE
    // E2E-only override: tests inject window.__E2E_ADDRESSES__ (via Playwright addInitScript) to
    // point the UI at the freshly deployed LOCAL chain. Gated to chainId 31337 so a stray/injected
    // global can never redirect a REAL network's contract or spender addresses (e.g. the
    // USDC-approval spender GreatCoinContractAddress). Undefined in production builds anyway.
    const e2eOverride =
        (chainId === LOCAL_CHAIN_ID
            && typeof globalThis !== 'undefined'
            && globalThis.__E2E_ADDRESSES__
            && globalThis.__E2E_ADDRESSES__[chainId]) || null
    const addressPackage = e2eOverride
        ? {
              ...staticPackage,
              ...e2eOverride,
              payToken: { ...staticPackage.payToken, ...e2eOverride.payToken },
              contracts: { ...staticPackage.contracts, ...e2eOverride.contracts },
              entropy: { ...staticPackage.entropy, ...e2eOverride.entropy },
          }
        : staticPackage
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

    // approve / EIP-2612 permit spender resolution. Two token paths, mirroring
    // PrizePoolBase._colletWithCoin:
    //   - GLC: pool.safeTransferFrom(payer, pool, ...) → spender = the PrizePool doing the
    //     collect. The lottery pool and the scratchcard pool are SEPARATE contracts, so the
    //     GLC spender is context-specific and MUST be passed in explicitly (glcSpender).
    //     It is never defaulted — a wrong default here silently approves the wrong pool.
    //   - Foreign coin (USDC…): the shared GLC contract does coin.mint(token, ..., payer) →
    //     spender = GreatCoinContractAddress, identical for both contexts.
    const resolveApproveSpender = (name, glcSpender) => {
        const isGlc = isAddress(name) ? isGreatCoin(name) : name === 'GLC';
        return isGlc ? glcSpender : addressPackage.contracts.GreatCoinContractAddress;
    };

    return {
        chainName: chains[chainId],
        addressPackage,
        payToken: addressPackage.payToken,
        contracts: addressPackage.contracts,
        ...addressPackage.contracts,
        ...addressPackage.payToken,
        entropyAddress: entropy.entropyAddress,
        entropyProvider: entropy.entropyProvider,
        // Lottery / GreatLottoCore context: GLC → the core PrizePool.
        getApproveSpender: (name) => resolveApproveSpender(name, addressPackage.contracts.PrizePoolContractAddress),
        // Scratchcard context: GLC → the SEPARATE ScratchCard PrizePool (never the lottery pool).
        // buy / issue / buyAndDraw WithSign + the pay-coin allowance UIs must use this variant.
        getScratchCardApproveSpender: (name) => resolveApproveSpender(name, addressPackage.contracts.ScratchCardPrizePoolContractAddress),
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
