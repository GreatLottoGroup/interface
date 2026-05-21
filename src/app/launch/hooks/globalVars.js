
import { isAddressEqual, formatUnits, parseUnits, BaseError, ContractFunctionRevertedError, ContractFunctionExecutionError, CallExecutionError  } from 'viem'  

const BlockPeriods = 30n;
const PerBlockTime = 12n;

const BlueMax = 46;
const BlueCount = 6;
const RedMax = 16;
const RedCount = 1;

const PricePerCount = 1n;
const PricePerCountEth = 10n ** 15n;

const IssueInterval = 300n;

const GreatCoinDecimals = 18
const GreatEthDecimals = 18
const DaoCoinDecimals = 18
const InvestmentCoinDecimals = 18

const DaoCoinMaxSupply = 10n ** 8n * 10n ** 18n
const InvestmentCoinMaxSupply = 10n ** 8n * 10n ** 18n

const InvestmentMinDepositAssets = 10000
const InvestmentMinDepositAssetsByEth = 10
const InvestmentMinRedeemShares = 10000

const ExecutorRewardSaveRate = 1n

const BottomNavHeight = 67;

const chains = {
    "42161":  "arbitrum",
    "421614": "arbitrumSepolia",
    "8453":   "base",
    "84532":  "baseSepolia",
    "31337":  "hardhat",
}

// ScratchCard 相关常量
const MaxAwardLevels = 32           // 与合约 AwardUtils.MAX_AWARD_TIERS 对齐
const MaxDrawQuantity = 10          // 与合约 ScratchCard.MAX_DRAW_QUANTITY 对齐
const ScratchCardPayCoins = ['USDT', 'USDC']  // MVP 仅支持稳定币
const EntropyFeeBufferRate = 1.2    // entropy fee 显示缓冲倍数
const CardArtAspectRatio = '5:3'    // 卡面长宽比（SVG viewBox）

// 区块浏览器映射（按 chainId）
const blockExplorers = {
    42161:  'https://arbiscan.io',
    421614: 'https://sepolia.arbiscan.io',
    8453:   'https://basescan.org',
    84532:  'https://sepolia.basescan.org',
    31337:  '',  // 本地无浏览器
}

const getTxUrl = (chainId, hash) => {
    const base = blockExplorers[chainId];
    return base ? `${base}/tx/${hash}` : '';
}

const getAddressUrl = (chainId, address) => {
    const base = blockExplorers[chainId];
    return base ? `${base}/address/${address}` : '';
}

const getNftMarketplaceUrl = (chainId, nftAddr, tokenId) => {
    // OpenSea 在 Arbitrum / Base 上同样支持
    const path = ({
        42161:  'arbitrum',
        421614: 'arbitrum_sepolia',
        8453:   'base',
        84532:  'base_sepolia',
    })[chainId];
    if (!path) return '';
    const root = (chainId === 421614 || chainId === 84532)
        ? 'https://testnets.opensea.io/assets/'
        : 'https://opensea.io/assets/';
    return `${root}${path}/${nftAddr}/${tokenId}`;
}

const OwnerAddress = process.env.NEXT_PUBLIC_OWNER_ADDRESS
const FinalBenefitAddress = process.env.NEXT_PUBLIC_BENEFIT_ADDRESS

const ServerUrl = process.env.NEXT_PUBLIC_SERVER_URL

const CoinList = {
    'GLC': {
        decimals: GreatCoinDecimals,
        isPermit: true
    },
    'GLETH': {
        decimals: GreatEthDecimals,
        isPermit: true,
        isEth: true
    },
    'DAI': {
        decimals: 18,
        isPermit: true,
        icon: '/MCDDai_32.webp'
    },
    'USDC': {
        decimals: 6,
        isPermit: true,
        icon: '/centre-usdc_28.webp'
    },
    'USDT': {
        decimals: 6,
        icon: '/tethernew_32.webp'
    },
    'WETH': {
        decimals: 18,
        isEth: true,
        icon: '/weth_28.webp'
    }
}

const getCoinListByIsEth = (isEthCoin, _CoinList) => {
    let list = [];
    for (const key in _CoinList) {
        if(!!_CoinList[key].isEth == isEthCoin){
            list.push(key);
        }
    }
    return list;
}

var F = function(n){
	if(n < 1n){return 1n;}
	var result = 1n;
	for(var i = 1n; i <= n; i++){
		result = result * i;
	}
	return result;
};
var C = function(n, m){
    n = BigInt(n);
    m = BigInt(m);
	if(n < m){return 0n;}
	return F(n)/(F(n-m) * F(m));
};

const shortAddress = (address) => {
    return address ? (address.slice(0,6) + '...' + address.slice(-4)) : ''
}

const formatAmount = (amount, decimals) => {
    if(amount){
        return formatUnits(amount, decimals ?? GreatCoinDecimals);
    }else{
        return '0';
    }
}

const parseAmount = (amount, decimals) => {
    if(amount){
        return parseUnits(amount.toString(), decimals ?? GreatCoinDecimals);
    }else{
        return 0n;
    }
}

const isOwner = (addr) => {
    return isAddressEqual(OwnerAddress, addr);
}

const errorHandle = (err) => {
    console.log(err)
    let result = err;
    if (err instanceof BaseError) {                
        console.log('ContractFunctionRevertedError')
        let errorData = _errorHandle(err, ContractFunctionRevertedError);
        if(errorData){
            let errorName = errorData.data?.errorName ?? '';
            let args = errorData.data?.args ?? [];
            result = 'ContractFunctionRevertedError: ' + errorName + "(" + args.join(', ') + ")";
        }
        if(!errorData){
            console.log('CallExecutionError')
            errorData = _errorHandle(err, CallExecutionError);
            if(errorData){
                result = 'CallExecutionError: ' + errorData.cause;
            }
        }
        if(!errorData){
            console.log('ContractFunctionExecutionError')
            errorData = _errorHandle(err, ContractFunctionExecutionError);
            if(errorData){
                result = 'ContractFunctionExecutionError: ' + errorData.cause;
            }
        }
    }
    return result;
}

const _errorHandle = (err, errType) => {
    const _error = err.walk(_err => _err instanceof errType)
    if (_error instanceof errType) {
        return _error;
    }else{
        return false;
    }
}

const getBlockTime = (blockNumber, currentBlock) => {
    blockNumber = BigInt(blockNumber);
    if(blockNumber && currentBlock?.number && blockNumber >= currentBlock.number - BlockPeriods){
        return Number((blockNumber - currentBlock.number) * PerBlockTime + currentBlock.timestamp) * 1000
    }else{
        return 0
    }
}

export  {
    chains,

    BlockPeriods,
    PerBlockTime,

    IssueInterval,

    BlueMax,
    BlueCount,
    RedMax,
    RedCount,

    PricePerCount,
    PricePerCountEth,

    CoinList,
    getCoinListByIsEth,

    GreatCoinDecimals,
    DaoCoinDecimals,
    InvestmentCoinDecimals,

    F,
    C,

    OwnerAddress,
    FinalBenefitAddress,
    isOwner,

    shortAddress,
    formatAmount,
    parseAmount,

    DaoCoinMaxSupply,
    InvestmentCoinMaxSupply,

    InvestmentMinDepositAssets,
    InvestmentMinDepositAssetsByEth,
    InvestmentMinRedeemShares,

    errorHandle,

    ExecutorRewardSaveRate,

    ServerUrl,

    getBlockTime,

    BottomNavHeight,

    MaxAwardLevels,
    MaxDrawQuantity,
    ScratchCardPayCoins,
    EntropyFeeBufferRate,
    CardArtAspectRatio,

    blockExplorers,
    getTxUrl,
    getAddressUrl,
    getNftMarketplaceUrl,
}