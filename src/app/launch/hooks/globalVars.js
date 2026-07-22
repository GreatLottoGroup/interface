
import { isAddressEqual, formatUnits, parseUnits, BaseError, ContractFunctionRevertedError, ContractFunctionExecutionError, CallExecutionError  } from 'viem'  

const PerBlockTime = 12n;

const BlueMax = 46;
const BlueCount = 6;
const RedMax = 16;
const RedCount = 1;

const PricePerCount = 1n;

const GreatCoinDecimals = 18

const BottomNavHeight = 67;

const chains = {
    "42161":    "arbitrum",
    "421614":   "arbitrumSepolia",
    "8453":     "base",
    "84532":    "baseSepolia",
    "10":       "optimism",
    "11155420": "optimismSepolia",
    "130":      "unichain",
    "1301":     "unichainSepolia",
    "31337":    "hardhat",
}

// 测试环境链：本地 hardhat（31337）+ 测试网（baseSepolia 84532 / arbitrumSepolia 421614 /
// optimismSepolia 11155420 / unichainSepolia 1301）。仅这些链启用测试水龙头等「仅测试」能力；
// 生产主网（base 8453 / arbitrum 42161 / optimism 10 / unichain 130）不在其列。
const TestChainIds = new Set([31337, 84532, 421614, 11155420, 1301]);
const isTestEnv = (chainId) => TestChainIds.has(Number(chainId));

// ScratchCard 相关常量
const MaxDrawQuantity = 10          // 与合约 ScratchCard.MAX_DRAW_QUANTITY 对齐（购买并开奖上限）
// 单独购买（不开奖）的前端上限：合约 buyScratchCard 不限量（仅受 remaining 约束），
// 这里给纯 UI 的 100 张软上限。校验在点击按钮时进行，输入框硬上限也用此值。
const MaxBuyQuantity = 100
// 刮刮卡购买/发行支付币：GLC + USDC 两币（USDT/DAI/ETH 轨已下线），与全局 CoinList、彩票购买、
// 刮刮卡发行页一致。⚠️ 不要再按 __E2E_ADDRESSES__ 分叉：历史上生产收窄为 ['USDC']、仅 E2E 放开 GLC，
// 结果生产购买页只显示 USDC，而 E2E 用例（07 付款矩阵）跑在放开 GLC 的分支上、永远无法召回该差异。
// 现统一为两币且不随环境分叉，购买页两币可选、E2E 与生产同口径。
const ScratchCardPayCoins = ['USDC', 'GLC']

// 区块浏览器映射（按 chainId）
const blockExplorers = {
    42161:    'https://arbiscan.io',
    421614:   'https://sepolia.arbiscan.io',
    8453:     'https://basescan.org',
    84532:    'https://sepolia.basescan.org',
    10:       'https://optimistic.etherscan.io',
    11155420: 'https://sepolia-optimism.etherscan.io',
    130:      'https://uniscan.xyz',
    1301:     'https://sepolia.uniscan.xyz',
    31337:    '',  // 本地无浏览器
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
    // OpenSea 在 Arbitrum / Base / Optimism / Unichain 上同样支持
    const path = ({
        42161:    'arbitrum',
        421614:   'arbitrum_sepolia',
        8453:     'base',
        84532:    'base_sepolia',
        10:       'optimism',
        11155420: 'optimism_sepolia',
        130:      'unichain',
        1301:     'unichain_sepolia',
    })[chainId];
    if (!path) return '';
    // 测试网走 testnets.opensea.io（复用 TestChainIds；31337 无 path 已在上方提前返回）。
    const root = TestChainIds.has(Number(chainId))
        ? 'https://testnets.opensea.io/assets/'
        : 'https://opensea.io/assets/';
    return `${root}${path}/${nftAddr}/${tokenId}`;
}

const OwnerAddress = process.env.NEXT_PUBLIC_OWNER_ADDRESS


// 全局只支持 GLC + USDC（USDT/DAI 稳定币与 GLETH/WETH ETH 轨已从共享层下线）。
const CoinList = {
    'USDC': {
        decimals: 6,
        isPermit: true,
        icon: '/centre-usdc_28.webp'
    },
    'GLC': {
        decimals: GreatCoinDecimals,
        isPermit: true,
        icon: '/logo-coin.svg'
    }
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

// Whole-token display formatter. A scratch-card's `price`, award prizes, top-prize and EV are
// stored on-chain as INTEGER token counts — the contract scales them by 10**decimals internally
// at spend time (via GreatLottoCoin.getAmount), so they are NOT wei. Render them as plain integers.
// Do NOT route these through formatAmount(): that divides by 10**decimals and turns a 1-token
// prize into "0.000000000000000001" dust (this was the manage/explore display bug). Genuine wei
// amounts (prizePool, allowance, balance, pending payout) must keep using formatAmount().
const formatWholeToken = (value) => {
    if (value == null) return '—';
    try { return BigInt(value).toString(); } catch { return String(value); }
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

export  {
    chains,
    TestChainIds,
    isTestEnv,

    PerBlockTime,

    BlueMax,
    BlueCount,
    RedMax,
    RedCount,

    PricePerCount,

    CoinList,

    GreatCoinDecimals,

    F,
    C,

    OwnerAddress,
    isOwner,

    shortAddress,
    formatAmount,
    parseAmount,
    formatWholeToken,

    errorHandle,

    BottomNavHeight,

    MaxDrawQuantity,
    MaxBuyQuantity,
    ScratchCardPayCoins,

    blockExplorers,
    getTxUrl,
    getAddressUrl,
    getNftMarketplaceUrl,
}