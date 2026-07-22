'use client';

import { Suspense, useContext } from 'react';

import { WagmiProvider } from 'wagmi'
import { http } from 'viem'
import { arbitrum, arbitrumSepolia, base, baseSepolia, optimism, optimismSepolia, unichain, unichainSepolia, hardhat, mainnet } from 'wagmi/chains'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { getDefaultConfig, RainbowKitProvider, darkTheme } from '@rainbow-me/rainbowkit';
import { metaMaskWallet, rainbowWallet, injectedWallet, rabbyWallet, walletConnectWallet, coinbaseWallet, base as baseWallet } from '@rainbow-me/rainbowkit/wallets';
import '@rainbow-me/rainbowkit/styles.css';

import { LocaleContext } from '@/hooks/localeContext'
import { ChannelAttributionProvider } from '@/launch/hooks/channelAttribution'

// Local hardhat/anvil RPC. Defaults to the hardhat standard :8545 (a developer's local
// deploy-local-and-sync chain). E2E overrides it via NEXT_PUBLIC_HARDHAT_RPC_URL so the app
// reads the e2e anvil (a SEPARATE port, e.g. :8546) instead of the developer's :8545 chain —
// keeping the e2e run fully isolated from local manual testing. Must be NEXT_PUBLIC_* to reach
// the browser bundle (plain E2E_ANVIL_PORT is server-only and invisible to this client module).
const hardhatRpcUrl = process.env.NEXT_PUBLIC_HARDHAT_RPC_URL || 'http://127.0.0.1:8545';
hardhat.rpcUrls.default.http = [hardhatRpcUrl];
// Label the chain-selector chip with the port. Parse it defensively — a bad NEXT_PUBLIC_
// value must never `throw` at module eval (that would white-screen the whole /launch route),
// and this is only a cosmetic label, so `new URL()` (which throws on a schemeless value) is
// the wrong tool here.
const hardhatPort = hardhatRpcUrl.match(/:(\d+)(?:\/|$)/)?.[1];
hardhat.name = hardhatPort ? `Localhost ${hardhatPort}` : 'Localhost';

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
optimism.rpcUrls.default.http = [
    'https://opt-mainnet.g.alchemy.com/v2/' + process.env.NEXT_PUBLIC_ALCHEMY_API_KEY,
];
optimismSepolia.rpcUrls.default.http = [
    'https://opt-sepolia.g.alchemy.com/v2/' + process.env.NEXT_PUBLIC_ALCHEMY_API_KEY,
];
unichain.rpcUrls.default.http = [
    'https://unichain-mainnet.g.alchemy.com/v2/' + process.env.NEXT_PUBLIC_ALCHEMY_API_KEY,
];
unichainSepolia.rpcUrls.default.http = [
    'https://unichain-sepolia.g.alchemy.com/v2/' + process.env.NEXT_PUBLIC_ALCHEMY_API_KEY,
];
// RainbowKit/wagmi 隐式用 Ethereum mainnet 做 ENS 解析（连接后反向解析地址→ENS 名/头像）。
// mainnet 不在 chains 列表里也无 RPC override 时，viem 回退到内置默认公共 RPC eth.merkle.io，
// 该端点无 Access-Control-Allow-Origin，从 localhost 发请求被 CORS 预检拦下并刷屏报错。
// 这里把 mainnet 默认 RPC 也指向 Alchemy（不加进 chains，仅供 ENS 内部解析用）。
mainnet.rpcUrls.default.http = [
    'https://eth-mainnet.g.alchemy.com/v2/' + process.env.NEXT_PUBLIC_ALCHEMY_API_KEY,
];

const enableHardhat = process.env.NEXT_PUBLIC_ENABLE_HARDHAT === 'true';

// Local hardhat goes FIRST when enabled so it is chains[0] — the chain wagmi defaults to while
// DISCONNECTED (no persisted selection). Contracts are only deployed locally on 31337, so this
// lets disconnected browse (e.g. buy-card catalog) resolve the local ScratchCard address instead
// of defaulting to Arbitrum (nothing deployed there locally → "contract not configured").
// Production never sets NEXT_PUBLIC_ENABLE_HARDHAT, so it keeps Arbitrum first — unchanged.

const appChains = enableHardhat ? [
    hardhat,
    arbitrumSepolia,
    baseSepolia,
    optimismSepolia,
    unichainSepolia,
    arbitrum,
    base,
    optimism,
    unichain,
] : [
    arbitrumSepolia,
    baseSepolia,
    optimismSepolia,
    unichainSepolia,
];

// 钱包弹窗慢的根因：默认给每条链建一个裸 http()（无批处理、无 fallback）。写交易前
// simulateContract 会串行打 eth_call / 估 gas / 取 nonce / fee 等 5-7 个 JSON-RPC，逐个独立
// HTTPS 往返到单一 Alchemy 端点，全部 resolve 后钱包才弹出。显式传 batch:true 的 transports，
// 把这些请求合并成 1 次 HTTP 往返 → 弹窗延迟大幅下降。
// rpcUrls.default.http[0] 已在上方按链覆盖为 Alchemy 端点（hardhat 用其内置 127.0.0.1:8545）。
const appTransports = Object.fromEntries(
    appChains.map((chain) => [
        chain.id,
        http(chain.rpcUrls.default.http[0], { batch: true }),
    ])
);

// RainbowKit 的 getDefaultConfig 直接返回 wagmi Config（不再 createConfig 包一层），
// 并透传 wagmi CreateConfigParameters，故现有 batch:true transports 原样保留。
// projectId 必填，统一传真实值（不再按 env 门控本地）—— WalletConnect 为懒连接（不点扫码
// 不主动连 relay），本地通常不刷 wss 报错。ssr:false：静态导出（output:'export'）无 SSR。
//
// ⚠️ projectId 兜底：RainbowKit 的 getDefaultConfig 在模块求值期急切构建 WalletConnect
// connector，projectId 为空串会**直接 throw**（"No projectId found"）令整个 /launch 路由
// 在 import 即崩。新 clone 用 .env.example（空 projectId）跑 dev/build 会白屏。故空值时回退
// 到 RainbowKit 内置 example projectId 占位（注入式钱包正常，仅 WC 扫码不可用），把「硬崩」
// 降级为「WC 扫码不可用」。生产/本地真实联调务必在 .env.local 配真 projectId。
const walletConnectProjectId =
    process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || 'YOUR_PROJECT_ID';

// ⚠️ 写交易弹窗慢的根因(RainbowKit 迁移后):getDefaultConfig 的默认钱包列表里的
// `metaMaskWallet` 即便扩展已注入,用的也不是 wagmi 原生 injected(),而是 @metamask/sdk
// 的 metaMask() connector。SDK 在 eth_sendTransaction 前会走一层 communication-layer
// (socket.io)/analytics/install 检测,拖慢 MetaMask 弹窗出现。这里显式用 `wallets`
// 覆盖默认列表:注入式钱包走 injectedWallet(直接 window.ethereum.request,无 SDK,秒弹),
// 保留 Rabby / Coinbase / WalletConnect(WC 懒连接,仅扫码时初始化)。
// injectedWallet 会捕获 MetaMask 扩展(它就是 window.ethereum 的注入方),故 MetaMask 用户
// 走的是原生 injected 直连而非 SDK。
// Coinbase 系并列两项:baseWallet(RainbowKit 新 `base` connector,底层 Base Account SDK,
// 与首发 Base 链契合) + 经典 coinbaseWallet。后者在 rainbowkit 2.2.11 起标记 @deprecated
// ("Use `base` instead",仅向后兼容、功能正常),此处保留以覆盖仍用经典 Coinbase Wallet 的用户;
// 待其真正移除前再单独下线。`base` 与 wagmi/chains 的 `base` 链同名,故 `as baseWallet` 避冲突。
const config = getDefaultConfig({
    appName: 'GreatLotto',
    projectId: walletConnectProjectId,
    chains: appChains,
    transports: appTransports,
    ssr: false,
    wallets: [
        {
            groupName: 'Popular',
            // coinbaseWallet 的删除线是 @deprecated 提示(仅 IDE hint,不影响 build/lint),有意保留,见上方注释。
            wallets: [metaMaskWallet, rainbowWallet, rabbyWallet, baseWallet, coinbaseWallet, walletConnectWallet, injectedWallet],
        },
    ],
})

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

// 站点 locale → RainbowKit Locale（核验自已发布的 2.2.11 locale 联合类型）。
// 注意：RainbowKit 无 'es-ES'（有 'es'/'es-419'），故 es→'es'；旧 ConnectKit map 曾把
// zh-HK（繁中）错落 zh-CN（简中），此处修正为 zh-HK→'zh-HK'。未命中回退 'en-US'。
const rainbowKitLocale = {
    en: 'en-US',
    fr: 'fr-FR',
    es: 'es',
    pt: 'pt-BR',
    ja: 'ja',
    'zh-CN': 'zh-CN',
    'zh-HK': 'zh-HK',
}

// 深合并：把 token 覆盖叠到 darkTheme() 返回的普通对象上。免 lodash.merge 依赖。
// 仅处理 plain object 递归；其余值直接覆盖（主题对象无数组字段）。
function deepMerge(base, override) {
    const out = { ...base };
    for (const key of Object.keys(override)) {
        const a = base?.[key];
        const b = override[key];
        if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
            out[key] = deepMerge(a, b);
        } else {
            out[key] = b;
        }
    }
    return out;
}

// 主题对齐 tokens.css（单一真源）+ 增强（弹窗 cyan 辉光 / 独立遮罩 / 菜单·选中态分级 / 字体）。
// darkTheme() 入参（accentColor 等）在生成阶段消费，用字面值；colors/radii/shadows 字段在
// [data-rk] 作用域内可被 :root 的 CSS 变量继承，故用 var() 保持 token 单一真源。
const greatLottoTheme = deepMerge(darkTheme({
    accentColor: '#00E5FF',            // = --accent-cyan，作为基底
    accentColorForeground: '#0A0E1A',  // = --bg-base（强调色上的前景）
    borderRadius: 'medium',
    overlayBlur: 'small',
}), {
    colors: {
        modalBackground:                 'var(--bg-elevated)',
        modalBorder:                     'var(--border-subtle)',
        modalText:                       'var(--text-primary)',
        modalTextSecondary:              'var(--text-secondary)',
        modalTextDim:                    'var(--text-muted)',
        modalBackdrop:                   'rgba(10, 14, 26, 0.72)',
        connectButtonBackground:         'var(--bg-overlay)',
        // 去掉官方按钮默认叠的白色渐变高光（显“凸起/发亮”），配合上面的 bg-overlay 得到扁平底色，
        // 更贴合站点自有 Button 的扁平观感。
        connectButtonInnerBackground:    'transparent',
        connectButtonText:               'var(--text-primary)',
        actionButtonSecondaryBackground: 'var(--bg-overlay)',
        generalBorder:                   'var(--border-subtle)',
        generalBorderDim:                'var(--border-subtle)',
        menuItemBackground:              'var(--bg-overlay)',
        closeButton:                     'var(--text-secondary)',
        closeButtonBackground:           'var(--bg-overlay)',
        accentColor:                     'var(--accent-cyan)',
        connectionIndicator:             'var(--success)',
        error:                           'var(--danger)',
        selectedOptionBorder:            'var(--accent-cyan)',
    },
    radii: {
        modal:         'var(--radius-lg)',
        modalMobile:   'var(--radius-lg)',
        actionButton:  'var(--radius-md)',
        connectButton: 'var(--radius-md)',
        menuButton:    'var(--radius-md)',
    },
    shadows: {
        // 弹窗保留品牌 cyan 辉光，选中钱包 violet 辉光，与首页 glow 呼应。
        // connectButton 去辉光（'none'）：拉齐 header 里自有 Button(secondary) 的无辉光观感
        // （TRANSACTIONS 实测 box-shadow:none）。
        dialog:         'var(--shadow-glow-cyan)',
        connectButton:  'none',
        selectedWallet: 'var(--shadow-glow-violet)',
    },
    // 部分拉齐官方 ConnectButton 到站点自有 Button（secondary/sm）风格：脱离 RainbowKit 自带的
    // SFRounded 圆体，改用站点 body 字体栈（--font-sans），让 header 三个按钮字体一致。
    // （尺寸/大写/字距/描边是官方按钮编译死的、主题变量够不到，无法完全一致。）
    fonts: {
        body: 'var(--font-sans), system-ui, -apple-system, sans-serif',
    },
})

export default function AppLayout({ children }) {

    const locale = useContext(LocaleContext)

  return (
    <WagmiProvider config={config}>
        <QueryClientProvider client={queryClient}>
            <RainbowKitProvider
                theme={greatLottoTheme}
                locale={rainbowKitLocale[locale] ?? 'en-US'}
                modalSize="wide"
                showRecentTransactions={true}
            >
                {/* Shared, on-chain-validated channel attribution for both buy flows.
                    Suspense required: the provider reads useSearchParams (static export). */}
                <Suspense fallback={null}>
                    <ChannelAttributionProvider>
                        { children }
                    </ChannelAttributionProvider>
                </Suspense>
            </RainbowKitProvider>
        </QueryClientProvider>
    </WagmiProvider>
  )
}
