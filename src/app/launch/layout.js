'use client';

import { useContext } from 'react';

import { WagmiProvider, createConfig } from 'wagmi'
import { http } from 'viem'
import { arbitrum, arbitrumSepolia, base, baseSepolia, hardhat, mainnet } from 'wagmi/chains'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { getDefaultConfig, ConnectKitProvider  } from 'connectkit';

import Image from 'next/image'
import { blo } from "blo";

import { LocaleContext } from '@/hooks/localeContext'

hardhat.name = "Localhost 8545";

arbitrum.rpcUrls.default.http = [
    'https://arb-mainnet.g.alchemy.com/v2/' + process.env.NEXT_PUBLIC_ALCHEMY_API_KEY,
];
arbitrumSepolia.rpcUrls.default.http = [
    'https://arb-sepolia.g.alchemy.com/v2/' + process.env.NEXT_PUBLIC_ALCHEMY_API_KEY,
];
base.rpcUrls.default.http = [
    'https://base-mainnet.g.alchemy.com/v2/' + process.env.NEXT_PUBLIC_ALCHEMY_API_KEY,
];
baseSepolia.rpcUrls.default.http = [
    'https://base-sepolia.g.alchemy.com/v2/' + process.env.NEXT_PUBLIC_ALCHEMY_API_KEY,
];
// ConnectKit 的 getDefaultConfig 隐式用 Ethereum mainnet 做 ENS 解析（连接后反向解析地址→ENS 名/头像）。
// mainnet 不在 chains 列表里也无 RPC override 时，viem 回退到内置默认公共 RPC eth.merkle.io，
// 该端点无 Access-Control-Allow-Origin，从 localhost 发请求被 CORS 预检拦下并刷屏报错。
// 这里把 mainnet 默认 RPC 也指向 Alchemy（不加进 chains，仅供 ENS 内部解析用）。
mainnet.rpcUrls.default.http = [
    'https://eth-mainnet.g.alchemy.com/v2/' + process.env.NEXT_PUBLIC_ALCHEMY_API_KEY,
];

const enableHardhat = process.env.NEXT_PUBLIC_ENABLE_HARDHAT === 'true';

// 本地开发默认用注入式插件钱包（MetaMask/Rabby），不需要 WalletConnect 扫码。
// 只要传了 walletConnectProjectId，ConnectKit 就会注册 WalletConnect connector 并预连
// wss://relay.walletconnect.org —— 在本地/受限网络下连不通会持续刷 WebSocket failed 报错。
// 故仅在显式开启时才传 projectId（生产部署设 NEXT_PUBLIC_ENABLE_WALLETCONNECT=true 即可保留）。
const enableWalletConnect = process.env.NEXT_PUBLIC_ENABLE_WALLETCONNECT === 'true';

const appChains = [
    arbitrum,
    arbitrumSepolia,
    base,
    baseSepolia,
    ...(enableHardhat ? [hardhat] : []),
];

// 钱包弹窗慢的根因：ConnectKit 的 getDefaultConfig 默认给每条链建一个裸 http()（无批处理、
// 无 fallback）。写交易前 simulateContract 会串行打 eth_call / 估 gas / 取 nonce / fee 等
// 5-7 个 JSON-RPC，逐个独立 HTTPS 往返到单一 Alchemy 端点，全部 resolve 后钱包才弹出。
// 显式传 batch:true 的 transports，把这些请求合并成 1 次 HTTP 往返 → 弹窗延迟大幅下降。
// rpcUrls.default.http[0] 已在上方按链覆盖为 Alchemy 端点（hardhat 用其内置 127.0.0.1:8545）。
const appTransports = Object.fromEntries(
    appChains.map((chain) => [
        chain.id,
        http(chain.rpcUrls.default.http[0], { batch: true }),
    ])
);

const cnf = getDefaultConfig({
    appName: 'GreatLotto',
    chains: appChains,
    transports: appTransports,
    walletConnectProjectId: enableWalletConnect
        ? process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID
        : undefined,
})

const config = createConfig(cnf)

// 合约读取缓存默认值（cache-contract-reads-react-query, design D4）。
// staleTime 60s：返回/切 tab 在窗口内瞬时回显、不重打 RPC；本人操作经写后精准 invalidate
// 立即反映，60s 仅影响他人引起的链上变化滞后（已与产品确认接受）。
// refetchOnWindowFocus 关：切走再切回不触发批量重取。
// ⚠️ 强时效写前预读（permit nonce / approve 后 allowance re-read / 喂写交易的 fee·balance）
// 由调用点覆写 staleTime:0 fresh read（design D6），不吃这里的 60s 默认。
const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            staleTime: 60_000,
            gcTime: 5 * 60_000,
            refetchOnWindowFocus: false,
            retry: 1,
        },
    },
})

const MyAvatar = ({ address, ensImage, ensName, size, radius }) => {
    return (
        <Image src={ensImage || blo(address)} alt={ensName || address} style={{
            overflow: "hidden",
            borderRadius: radius,
        }} width={size} height={size} />
    )
}

const connectKitLanguage = {
    en: 'en-US',
    fr: 'fr-FR',
    es: 'es-ES',
    pt: 'pt-BR',
    ja: 'ja-JP',
    'zh-CN': 'zh-CN',
    'zh-HK': 'zh-CN',
}

const ckCustomTheme = {
    '--ck-body-background':           'var(--bg-elevated)',
    '--ck-body-background-secondary': 'var(--bg-base)',
    '--ck-body-color':                'var(--text-primary)',
    '--ck-body-color-muted':          'var(--text-secondary)',
    '--ck-primary-button-background': 'var(--bg-overlay)',
    '--ck-primary-button-color':      'var(--text-primary)',
    '--ck-primary-button-hover-background': 'rgba(0, 229, 255, 0.08)',
    '--ck-secondary-button-background': 'var(--bg-overlay)',
    '--ck-secondary-button-color':      'var(--text-primary)',
    '--ck-focus-color':               'var(--accent-cyan)',
    '--ck-border-radius':             'var(--radius-md)',
}

export default function AppLayout({ children }) {

    const locale = useContext(LocaleContext)

  return (
    <WagmiProvider config={config}>
        <QueryClientProvider client={queryClient}>
            <ConnectKitProvider mode="dark" customTheme={ckCustomTheme} options={{
                customAvatar: MyAvatar,
                language: connectKitLanguage[locale]
            }}
            >
                { children }
            </ConnectKitProvider>
        </QueryClientProvider>
    </WagmiProvider>
  )
}
