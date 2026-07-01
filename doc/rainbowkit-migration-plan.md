# RainbowKit 迁移方案（从 ConnectKit）

> 状态：方案待评审 · 创建 2026-06-30
> 范围：interface 仓前端钱包连接层，从 `connectkit@1.8.2` 迁移到 `@rainbow-me/rainbowkit@2.2.11`
> 约束（已与决策方确认）：
> 1. **样式保持现有网站风格**，并借 RainbowKit 更细的主题面进一步增强
> 2. **wagmi 保持 2.x**（不升 3，RainbowKit 2.2.11 peer dep = `wagmi ^2.9.0`，不支持 wagmi 3）
> 3. **不动 transactionBar 功能**（自有持久化交易中枢保留），但**启用 RainbowKit recent-tx 能力与之共存**
> 4. **ChainIcon 改用 RainbowKit「当前链」icon**（经 `ConnectButton.Custom` 的 `chain.iconUrl`）
>
> 决策方追加的 4 项细化（2026-06-30）：
> - (a) **projectId 统一用当前的真实 projectId**，删除「本地开发不传 projectId」的条件逻辑
> - (b) **头像不做自定义**，用 RainbowKit 默认头像（删除 `blo` 自定义 avatar）
> - (c) **测试网 icon 不特殊处理**，用 RainbowKit 默认行为
> - (d) **启用 `showRecentTransactions`**，与 transactionBar 共存；transactionBar 功能一行不改

---

## 0. 决策依据（事实核验）

所有 RainbowKit API 形状均**直接读自已安装的 `@rainbow-me/rainbowkit@2.2.11` 的 `.d.ts` 类型定义**（非文档/记忆）：

| 事实 | 来源 | 对方案的影响 |
|---|---|---|
| 最新版 2.2.11，peer dep `wagmi ^2.9.0` / `viem 2.x` | npm registry | wagmi 留 2.x，无冲突 |
| `getDefaultConfig` 接受 `transports` 透传 wagmi `CreateConfigParameters` | `config/getDefaultConfig.d.ts` | 现有 `batch:true` transports 可原样保留 |
| `getDefaultConfig` 的 **`projectId` 为必填**（ConnectKit 里可选） | 同上 | 统一传当前真实 projectId，见 §3.2 |
| `Theme = ThemeVars`，含 `colors`(29) / `shadows`(6) / `radii`(5) / `fonts`(1) / `blurs`(1) 可逐字段覆盖 | `themes/darkTheme.d.ts` | 样式可精确对齐+增强，见 §4 |
| `RainbowKitProvider` 支持 `theme` / `locale` / `avatar` / `showRecentTransactions` / `initialChain` | `RainbowKitProvider.d.ts` | i18n、主题平移；recent-tx 启用（细化 d）；avatar 用默认（细化 b） |
| `Locale` 含 `'zh-CN' | 'zh-HK' | 'zh-TW' | 'en-US' | 'ja' | 'ko' | 'ru' | ...` | `locales/index.d.ts` | i18n 7 语言可映射 |
| `AvatarComponentProps = { address, ensImage?, size }` | `AvatarContext.d.ts` | ⚠️ 比 ConnectKit 少 `ensName`/`radius` 参数，头像组件需改签名 |
| `ConnectButton.Custom` render-prop 提供 `chain.{hasIcon, iconUrl, iconBackground, name}` + `openConnectModal`/`openAccountModal` + `account.{displayName, ...}` | `ConnectButton/ConnectButtonRenderer.d.ts` | 连接按钮 + ChainIcon 均由此实现 |
| `showRecentTransactions` 默认 `false` | `RainbowKitProvider.d.ts` | 不传即不启用，与保留 transactionBar 零冲突 |

---

## 1. 现状盘点（迁移足迹）

ConnectKit 仅 3 个文件、5 个符号在用（其余 20+ 文件用的是 wagmi hooks，与钱包库无关，**不动**）：

| 文件 | 当前用法 | 迁移动作 |
|---|---|---|
| [src/app/launch/layout.js](../src/app/launch/layout.js) | `getDefaultConfig` + `createConfig` + `ConnectKitProvider`（`mode`/`customTheme`/`options.customAvatar`/`options.language`） | 重写 config + Provider，见 §3 / §4 |
| [src/app/launch/components/connectKitButtonCustom.js](../src/app/launch/components/connectKitButtonCustom.js) | `ConnectKitButton.Custom` + `Avatar` | 改用 `ConnectButton.Custom`，见 §5 |
| [src/app/launch/components/transactionBar.js](../src/app/launch/components/transactionBar.js):6,114 | `ChainIcon` | 改用 RainbowKit 当前链 icon，见 §7 |
| [src/app/launch/hooks/write.js](../src/app/launch/hooks/write.js):84 | （新增）登记 recent-tx | 加 `useAddRecentTransaction`，见 §6 |

**不动清单**（重要）：
- [transactions.js](../src/app/launch/hooks/transactions.js) 交易状态中枢 —— 保留
- [transactionBar.js](../src/app/launch/components/transactionBar.js) 除 `ChainIcon` 外的全部逻辑 —— 保留
- 所有 `useAccount`/`useChainId`/`useConfig`/`writeContract` 等 wagmi 调用 —— wagmi 不变，零改动
- [renderWithProviders.jsx](../test/renderWithProviders.jsx) 单测夹具（裸 `createConfig`，不含 ConnectKit）—— 保留
- e2e EIP-6963 自动连接 —— 与 UI 库无关，保留

---

## 2. 依赖变更

```jsonc
// package.json
// 移除
- "connectkit": "1.8.2",
- "blo": "^1.1.1",         // 头像不再自定义（细化 b），全站仅 layout.js 用到 → 一并移除
// 新增
+ "@rainbow-me/rainbowkit": "^2.2.11",
+ "lodash.merge": "^4.6.2",   // 用于 darkTheme() 深合并覆盖（见 §4）；或自写 5 行 deep-merge 免依赖

// 保持不动
  "wagmi": "^2.13.3",      // 维持 2.x
  "viem": "^2.21.9",       // 可顺手升 2.x 最新，非必须
  "@tanstack/react-query": "^5.29.0",
```

> 已核验 `blo` 全站仅 [layout.js:12,96](../src/app/launch/layout.js#L12) 两处（自定义头像）使用，移除头像后无残留引用，可安全删依赖。

> RainbowKit 把样式编译进自带的 vanilla-extract CSS，需在 app 顶层 **import 一次** `@rainbow-me/rainbowkit/styles.css`（见 §3.1）。

包管理器：仓内统一 **pnpm**（见工作区约定）。执行 `pnpm remove connectkit && pnpm add @rainbow-me/rainbowkit lodash.merge`。

---

## 3. layout.js 重写

### 3.1 顶层样式 import

RainbowKit 需要其基础 CSS 才能正确渲染弹窗（vanilla-extract 产物）。在 `layout.js` 顶部加：

```js
import '@rainbow-me/rainbowkit/styles.css';
```

> 此 CSS 仅作用于 `[data-rk]` 作用域，不污染你的 Tailwind/token 体系。我们的主题覆盖（§4）在其之上生效。

### 3.2 config：`getDefaultConfig` 替换（transports 保留，projectId 处理是关键坑）

```js
// 旧（connectkit）
import { getDefaultConfig } from 'connectkit';
const cnf = getDefaultConfig({ appName, chains, transports, walletConnectProjectId: ... })
const config = createConfig(cnf)

// 新（rainbowkit）—— getDefaultConfig 直接返回 wagmi Config，不再 createConfig 包一层
import { getDefaultConfig } from '@rainbow-me/rainbowkit';

const config = getDefaultConfig({
    appName: 'GreatLotto',
    projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID,  // 统一用当前真实 projectId
    chains: appChains,                    // 注意 RainbowKit 要求 chains 为非空 tuple
    transports: appTransports,            // ✅ 现有 batch:true transports 原样透传
    ssr: false,                           // 静态导出（output:'export'），无 SSR
});
```

**projectId 决策（细化 a）**：统一用当前的真实 `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`，**删除原 ConnectKit 里「本地开发不传 projectId」的条件逻辑**（原 [layout.js:40-44,70-72](../src/app/launch/layout.js#L40-L44)）。RainbowKit 的 `projectId` 为必填，统一传真实值最简洁，无需占位/条件分支。

> ⚠️ 副作用提示：原条件逻辑的初衷是「本地开发不注册 WalletConnect connector，避免连不通 `wss://relay.walletconnect.org` 时持续刷 WebSocket 报错」。统一传真实 projectId 后，本地也会注册 WalletConnect connector。实测中 RainbowKit 的 WalletConnect 是**懒连接**（不点扫码不会主动连 relay），通常不刷错；§8 验收需确认本地控制台无 wss 报错刷屏。若确实出现，退路见 §9 R2（用 `wallets` 自定义钱包列表本地剔除 WC）。

**chains tuple 类型**：RainbowKit 的 `_chains = readonly [Chain, ...Chain[]]`（非空元组）。现有 `appChains` 是普通数组且含条件 `...(enableHardhat ? [hardhat] : [])`，运行时恒非空（至少 4 条），纯 JS 无类型校验，不受影响。保持现状即可。

**RPC override 与 ENS mainnet**：[layout.js:18-36](../src/app/launch/layout.js#L18-L36) 对各链 `rpcUrls.default.http` 的 Alchemy 覆盖、以及 mainnet 仅供 ENS 解析的 RPC 覆盖 —— **全部保留不变**（这是 viem chain 层的配置，与钱包库无关）。

### 3.3 Provider 树重写

```js
// 旧
<WagmiProvider config={config}>
  <QueryClientProvider client={queryClient}>
    <ConnectKitProvider mode="dark" customTheme={ckCustomTheme} options={{ customAvatar: MyAvatar, language: connectKitLanguage[locale] }}>
      {children}
    </ConnectKitProvider>
  </QueryClientProvider>
</WagmiProvider>

// 新
<WagmiProvider config={config}>
  <QueryClientProvider client={queryClient}>
    <RainbowKitProvider
        theme={greatLottoTheme}              // §4 自定义主题
        locale={rainbowKitLocale[locale]}    // §3.5 i18n 映射
        modalSize="compact"                  // 可选：紧凑弹窗，更贴合本站
        showRecentTransactions={true}        // 细化 d：启用 recent-tx，与 transactionBar 共存
        // avatar 不传 → 用 RainbowKit 默认头像（细化 b）
    >
      {children}
    </RainbowKitProvider>
  </QueryClientProvider>
</WagmiProvider>
```

### 3.4 头像：用默认头像（细化 b，不做自定义）

**删除** ConnectKit 时期的 `customAvatar`/`MyAvatar`/`blo` 头像逻辑，不向 `RainbowKitProvider` 传 `avatar` prop，使用 RainbowKit 内置默认头像（ENS 头像优先，无则生成默认图案）。

> 连带影响：连接按钮（§5）里原本用 `blo(address)` 画的小头像也一并改为不画自定义头像——可直接用 `account.ensAvatar`（RainbowKit 已解析），或在按钮里仅显示 `displayName` 不显示头像。详见 §5 更新后的按钮代码。若全站 `blo` 仅此一处使用，可从 deps 移除（§2）。

### 3.5 i18n locale 映射

RainbowKit 内置 locale 覆盖你的 7 语言。建一个映射（替代原 `connectKitLanguage`）：

```js
// 把站点 locale → RainbowKit Locale
const rainbowKitLocale = {
    en: 'en-US',
    zh: 'zh-CN',
    'zh-TW': 'zh-TW',   // 视站点实际 locale key 调整
    ja: 'ja',
    ko: 'ko',
    ru: 'ru',
    // ... 按站点 next-intl 的 locale 列表补全
};
```

> 验收时核对站点 `next-intl` 实际 locale key 集合（见 i18n 配置），确保每个 key 都映射到合法 RainbowKit `Locale`；缺失的回退 `'en-US'`。

---

## 4. 主题：对齐现有风格 + 增强（核心增值点）

RainbowKit 的 `darkTheme()` 返回**普通对象**，可逐字段深合并覆盖。映射目标 = [tokens.css](../src/app/styles/tokens.css)。

```js
import { darkTheme } from '@rainbow-me/rainbowkit';
import merge from 'lodash.merge';

// 注意：这里用十六进制/rgba 字面值，因为 RainbowKit 主题在 [data-rk] 作用域，
// 直接写 var(--bg-elevated) 也可（CSS 变量在 :root 定义，能被继承），
// 二选一——推荐写 var() 保持「token 单一真源」，下例用 var()。
const greatLottoTheme = merge(darkTheme({
    accentColor: '#00E5FF',            // = --accent-cyan，作为基底
    accentColorForeground: '#0A0E1A',  // = --bg-base（强调色上的前景）
    borderRadius: 'medium',
    overlayBlur: 'small',
}), {
    colors: {
        modalBackground:        'var(--bg-elevated)',     // #101529
        modalBorder:            'var(--border-subtle)',
        modalText:              'var(--text-primary)',
        modalTextSecondary:     'var(--text-secondary)',
        modalTextDim:           'var(--text-muted)',
        modalBackdrop:          'rgba(10, 14, 26, 0.72)', // --bg-base 半透明遮罩
        connectButtonBackground:'var(--bg-overlay)',
        connectButtonText:      'var(--text-primary)',
        actionButtonSecondaryBackground: 'var(--bg-overlay)',
        generalBorder:          'var(--border-subtle)',
        generalBorderDim:       'var(--border-subtle)',
        menuItemBackground:     'var(--bg-overlay)',
        closeButton:            'var(--text-secondary)',
        closeButtonBackground:  'var(--bg-overlay)',
        accentColor:            'var(--accent-cyan)',
        connectionIndicator:    'var(--success)',
        error:                  'var(--danger)',
        selectedOptionBorder:   'var(--accent-cyan)',
    },
    radii: {
        modal:        'var(--radius-lg)',   // 16px
        modalMobile:  'var(--radius-lg)',
        actionButton: 'var(--radius-md)',   // 12px
        connectButton:'var(--radius-md)',
        menuButton:   'var(--radius-md)',
    },
    shadows: {
        dialog:       'var(--shadow-glow-cyan)',   // 增强点：弹窗带品牌 cyan 辉光
        connectButton:'var(--shadow-glow-cyan)',
        selectedWallet: 'var(--shadow-glow-violet)',
    },
    // fonts.body 可设为 geist 字体栈（站点用 geist），增强一致性：
    // fonts: { body: 'var(--font-geist-sans), ...' },
});
```

### 相对 ConnectKit 的「增强」面（决策方明确要的）

| 增强项 | ConnectKit 做不到 | RainbowKit 可做 |
|---|---|---|
| 弹窗品牌辉光 | 无 shadow 细粒度控制 | `shadows.dialog` = 你的 `--shadow-glow-cyan` |
| 遮罩层调校 | 仅 body 背景 | `modalBackdrop` + `blurs.modalOverlay` 独立控制 |
| 钱包项/菜单项分级 | 仅 secondary button | `menuItemBackground` / `selectedWallet` 阴影分别调 |
| 选中态描边 | 仅 focus 色 | `selectedOptionBorder` / `selectedWallet` |
| 字体统一 | 不暴露 | `fonts.body` 接 geist |

> **设计决策待定**（验收阶段拍板，非阻塞）：是否给弹窗加 cyan 辉光（`shadows.dialog`）。默认建议**加**——这是「进一步增强风格」的最直观体现，且与首页其它 glow 元素呼应。若觉得过重，置为 `'none'` 即回归朴素。

---

## 5. 连接按钮：`connectKitButtonCustom.js` → `ConnectButton.Custom`

render-prop 字段名变化（已核验自 `ConnectButtonRenderer.d.ts`）：

| ConnectKit | RainbowKit | 说明 |
|---|---|---|
| `isConnected` | 经 `account` / `chain` / `mounted` 推断 | 见下例守卫 |
| `show` | `openConnectModal` / `openAccountModal` | 未连接 vs 已连接分别用 |
| `address` | `account?.address` | |
| `truncatedAddress` | `account?.displayName` | RainbowKit 自动截断/ENS 名 |

头像不再自定义（细化 b）：已连接态可用 RainbowKit 解析好的 `account.ensAvatar`（无则显示一个 lucide 图标占位），不引 `blo`。

```js
'use client';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { useTranslations } from 'next-intl';
import { useContext } from 'react';
import { Wallet, CircleUser } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { IsDesktopContext } from '@/hooks/mediaQueryContext';

export default function ConnectWalletButton() {
    const t = useTranslations('Common');
    const isDesktop = useContext(IsDesktopContext);

    return (
        <ConnectButton.Custom>
            {({ account, chain, openConnectModal, openAccountModal, mounted }) => {
                const ready = mounted;
                const connected = ready && account && chain;

                if (!ready) {
                    return <Button variant="primary" size="sm" disabled aria-hidden style={{ opacity: 0 }} />;
                }
                if (connected) {
                    return (
                        <Button onClick={openAccountModal} variant="secondary" size="sm">
                            {account.ensAvatar
                                ? <img src={account.ensAvatar} alt="" width={20} height={20} style={{ borderRadius: '50%' }} />
                                : <CircleUser size={18} />}
                            {isDesktop && <span className="font-mono text-sm">{account.displayName}</span>}
                        </Button>
                    );
                }
                return (
                    <Button onClick={openConnectModal} variant="primary" size="sm">
                        <Wallet size={16} strokeWidth={2.2} />
                        <span>{t('connectWallet')}</span>
                    </Button>
                );
            }}
        </ConnectButton.Custom>
    );
}
```

> 头像策略：弹窗内（account modal）头像由 RainbowKit 默认渲染（§3.4）；header 按钮上仅用 `ensAvatar` 或图标占位，不再生成 blockie。若希望按钮也完全交给 RainbowKit，可改用非-Custom 的 `<ConnectButton accountStatus="avatar" />`，但那样会失去现有 `Button` 组件样式——故保留 Custom + 轻量占位。

> `mounted` 守卫是 RainbowKit 官方推荐（避免 hydration 前渲染连接态）。静态导出下尤其要保留。
> [template.js](../src/app/launch/template.js) 三处 `<ConnectKitButtonCustom />`（line 66/86/90）改为 `<ConnectWalletButton />`。文件可重命名 `connectKitButtonCustom.js` → `connectWalletButton.js`（连带 import 路径）。

---

## 6. RainbowKit recent-tx 与 transactionBar 共存（细化 d）

**目标**：启用 RainbowKit 的最近交易能力（account modal 里那个交易列表 + 连接按钮的 pending 转圈），**同时一行不改 transactionBar 的现有功能**。两者是**独立并行**的两套交易记录，各有各的存储与 UI：

| | transactionBar（保留） | RainbowKit recent-tx（新增） |
|---|---|---|
| 存储 | 你的 localStorage（按 `chainId+address` 分桶） | RainbowKit 内部 store（也是 localStorage，独立 key） |
| 状态推进 | 你的 `checkTransactions` 重查 receipt | RainbowKit 内部 `waitForPendingTransactions` 自动监听 |
| UI 入口 | header 的链切换按钮 + Popover/Sheet | account modal 内 + 连接按钮 pending 转圈 |
| 业务标签 | `action: functionName` | `description`（我们传同样的 functionName） |

**关键事实**（已核验自 `transactions/useAddRecentTransaction.d.ts` / `transactionStore.d.ts`）：
- `showRecentTransactions={true}` 仅**开启 UI 能力**，列表内容**不会自动填充**——RainbowKit 只显示你通过 `useAddRecentTransaction()` **主动登记**的交易。
- `useAddRecentTransaction()` 返回 `(tx: { hash, description, confirmations? }) => void`；登记后 **RainbowKit 自行监听 receipt 并把状态从 pending → confirmed/failed**，无需你再回报。

### 接入点：write.js 的唯一登记处

[write.js:84](../src/app/launch/hooks/write.js#L84) 是全站写交易拿到 hash 后的唯一登记点（已在调你的 `setTransaction`）。在它旁边并排加一行 RainbowKit 登记即可——**不动 transactionBar，不动你的 setTransaction**：

```js
// write.js 顶部
import { useAddRecentTransaction } from '@rainbow-me/rainbowkit';

export default function useWrite() {
    const config = useConfig();
    const setTransaction = useContext(SetTransactionContext);   // 保留：你的交易中枢
    const addRecentTransaction = useAddRecentTransaction();      // 新增：RainbowKit 登记
    // ...

    // 在 if(tx){ ... } 块内，紧挨现有 setTransaction({... status:'pending'}) 之后：
    if (tx) {
        setIsPending(true);
        setStatus('pending');
        setTransaction({ ...trans, hash: tx, status: 'pending' }, [], true);  // 你的，保留
        addRecentTransaction({ hash: tx, description: req.functionName });      // 新增，仅一行
        // ...后续 waitForTransactionReceipt / 第二次 setTransaction 全部保留不动
    }
}
```

> 注意：**不需要**在交易 confirmed 后再调 RainbowKit 更新状态——它内部已监听 receipt 自动推进。你现有的第二次 `setTransaction({... status})`（[write.js:106](../src/app/launch/hooks/write.js#L106)）只服务你自己的 transactionBar，保持原样。
> `description` 直接复用 `req.functionName`（与 transactionBar 的 `action` 同源）。若想要更友好的中文描述，可后续接 i18n 映射，非本次必须。

### 共存的 UI 表现

- 连接按钮：有 pending 交易时 RainbowKit 会让按钮显示转圈（`account.hasPendingTransactions`）——这是新增的视觉反馈，与 transactionBar 的红点**并存不冲突**（一个在按钮、一个在链切换钮）。
- account modal：点头像按钮打开 RainbowKit 弹窗，内含最近交易列表（带跳浏览器链接），与 transactionBar 的 Popover 是两个独立入口。

> 验收（§8）需确认：同一笔交易在 transactionBar 和 RainbowKit modal 两处都出现且状态各自正确推进；清空 transactionBar 不影响 RainbowKit 列表（两套独立存储，符合预期）。

---

## 7. ChainIcon：改用 RainbowKit 当前链 icon

[transactionBar.js:6,114](../src/app/launch/components/transactionBar.js#L114) 当前用 `<ChainIcon id={chainId} />`。改用 `ConnectButton.Custom` 暴露的 `chain.iconUrl`（已核验字段：`chain.{hasIcon, iconUrl, iconBackground, name}`）。

新建一个轻量组件 `chainBadge.js`。**测试网不特殊处理（细化 c）**：直接信任 RainbowKit 的 `hasIcon`——有就渲染官方 icon，没有（测试网/hardhat）就不渲染图标，由 transactionBar 既有的链名文字承担识别（[transactionBar.js:116-118](../src/app/launch/components/transactionBar.js#L116-L118) 桌面端已显示 `chainName`）。

```js
'use client';
import { ConnectButton } from '@rainbow-me/rainbowkit';

// 渲染「当前已连接链」的 RainbowKit 官方 icon；无内置 icon（测试网/hardhat）时不渲染（默认行为）
export function CurrentChainIcon({ size = 20 }) {
    return (
        <ConnectButton.Custom>
            {({ chain }) => {
                if (!chain?.hasIcon || !chain.iconUrl) return null;  // 默认行为，不做占位
                return (
                    <span
                        style={{
                            width: size, height: size, borderRadius: '50%', overflow: 'hidden',
                            background: chain.iconBackground || 'transparent', display: 'inline-block',
                        }}
                    >
                        <img src={chain.iconUrl} alt={chain.name || ''} width={size} height={size} />
                    </span>
                );
            }}
        </ConnectButton.Custom>
    );
}
```

transactionBar 内（这是**唯一**对 transactionBar 的改动——仅替换图标 import 与一处标签，功能逻辑不动）：
```js
// 删除： import { ChainIcon } from 'connectkit';
import { CurrentChainIcon } from './chainBadge';
// line 114： <ChainIcon id={chainId} />  →  <CurrentChainIcon size={20} />
```

> **行为说明（细化 c，已接受）**：
> - `arbitrum` / `base` 主网：显示 RainbowKit 内置 icon。
> - `arbitrumSepolia` / `baseSepolia` / `hardhat`：`hasIcon=false` → **不显示图标**，链名文字仍在（桌面端）。这是 RainbowKit 默认行为，按决策不做特殊补图标处理。
> - 注：此处 `<CurrentChainIcon>` 显示的「当前链」与按钮旁文字 `chainName` 同源（都是已连接链），语义一致。

`transactionBar` 的其余全部逻辑（localStorage、checkTransactions、pending 红点、Popover/Sheet）**完全不动**。

---

## 8. 验收清单（手动 + 自动）

迁移后逐项验证：

- [ ] `pnpm build` 通过（静态导出 `out/` 成功，无 SSR 报错）
- [ ] `pnpm lint` 通过
- [ ] `pnpm test:run` 全绿（单测夹具不含钱包库，预期不受影响——若有挂钩 connectkit 的测试需修）
- [ ] `pnpm e2e` 全绿（EIP-6963 自动连接 + 连接按钮 fallback 路径，见 [e2e/helpers/connect.js](../e2e/helpers/connect.js)）
- [ ] **本地（hardhat）开发**：统一真实 projectId 下，控制台无 `wss relay` 报错刷屏（细化 a；若刷错走 §9 R2）
- [ ] 连接弹窗外观对齐 token：背景 `#101529`、文字 `#E6EDF3`、强调 cyan、圆角、（可选）cyan 辉光
- [ ] i18n：切换站点语言，弹窗文案随之切换（核对每个 locale key 映射）
- [ ] 已连接态：header 按钮显示 `ensAvatar`（有则）或图标占位 + `displayName`（桌面）；account modal 内为 RainbowKit 默认头像（细化 b）
- [ ] 注入式钱包（MetaMask/Rabby）正常连接；Rainbow 钱包出现在列表
- [ ] WalletConnect 扫码（真实 projectId）可用
- [ ] **recent-tx 共存（细化 d）**：发一笔交易后，transactionBar 与 RainbowKit account modal **两处都出现**该交易；各自状态独立正确推进（pending → success/failed）
- [ ] **recent-tx 不干扰**：连接按钮 pending 转圈与 transactionBar 红点并存；清空 transactionBar 不影响 RainbowKit 列表（两套独立存储）
- [ ] transactionBar：当前链 icon（主网显示 / 测试网不显示，细化 c）、pending 红点、交易列表、清空、链切换 reload —— 功能全部如旧
- [ ] 移动端（Sheet）+ 桌面（Popover）两套交易栏交互正常

---

## 9. 风险与回退

| # | 风险 | 概率 | 缓解 / 回退 |
|---|---|---|---|
| R1 | wagmi 锁在 2.x（RainbowKit 不支持 wagmi 3） | 确定 | 决策已接受。未来 RainbowKit 支持 wagmi 3 后再统一升级。**这是本次迁移的明确取舍** |
| R2 | 统一真实 projectId 后本地注册 WC connector，可能刷 relay 报错 | 中 | RainbowKit WC 为懒连接，通常无碍；若刷错，退路：用 `wallets` 参数自定义钱包列表本地剔除 WC（`connectorsForWallets` 仅留 injected），或按 env 条件构建两套 config |
| R3 | RainbowKit `styles.css` 与 Tailwind v4 / 站点全局样式冲突 | 低 | RK 样式限定 `[data-rk]` 作用域，理论隔离；验收期重点看弹窗内外样式无串扰 |
| R4 | recent-tx 与 transactionBar 状态显示不一致引困惑 | 低 | 两套本就独立、各自正确推进；description 同源 functionName 已尽量对齐；若困惑可在 §4 文案上区分入口语义 |
| R5 | i18n locale key 与 RainbowKit `Locale` 不完全对应 | 低 | 映射表兜底回退 `'en-US'`；验收逐语言核对 |
| R6 | 单测/快照里有隐式依赖 ConnectKit DOM 结构 | 低 | 现夹具不含 ConnectKit（已核），预期无；若 e2e connect helper 依赖弹窗文案/结构需小调 [e2e/helpers/connect.js](../e2e/helpers/connect.js) |

**整体回退**：本次为前端表现层 + 1 个依赖替换，无合约/无数据迁移。如遇阻塞，`git revert` 单分支即可完全回退。建议在独立分支（如 `feature/migrate-to-rainbowkit`）实施。

---

## 10. 实施步骤（建议顺序）

1. 开分支 `feature/migrate-to-rainbowkit`
2. `pnpm remove connectkit blo && pnpm add @rainbow-me/rainbowkit lodash.merge`
3. [layout.js](../src/app/launch/layout.js)：import styles.css + 重写 config（§3.2，统一真实 projectId）+ Provider（§3.3，启用 `showRecentTransactions`、不传 `avatar`）+ locale 映射（§3.5）+ 主题对象（§4）；删除 `blo`/`MyAvatar`
4. 新建 `connectWalletButton.js`（§5），改 [template.js](../src/app/launch/template.js) 三处引用，删旧 `connectKitButtonCustom.js`
5. [write.js](../src/app/launch/hooks/write.js)：加 `useAddRecentTransaction` 并在 [write.js:84](../src/app/launch/hooks/write.js#L84) 旁登记一行（§6）—— 不动 transactionBar
6. 新建 `chainBadge.js`（§7），改 [transactionBar.js](../src/app/launch/components/transactionBar.js) 仅图标 import 一处，删 connectkit 的 ChainIcon import
7. 全仓 `grep -rn "connectkit\|from 'blo'\|from \"blo\"" src/` 确认无残留
8. 跑验收清单（§8）
9. 视觉微调主题（§4 增强项拍板）
10. 自检 → 代码 review → 合并

---

## 附录：tokens.css 字段 → RainbowKit 主题映射速查

| token (tokens.css) | 值 | RainbowKit 字段 |
|---|---|---|
| `--bg-base` | `#0A0E1A` | `accentColorForeground` / `modalBackdrop`(半透明) |
| `--bg-elevated` | `#101529` | `colors.modalBackground` |
| `--bg-overlay` | `rgba(255,255,255,.04)` | `connectButtonBackground` / `menuItemBackground` / `closeButtonBackground` |
| `--border-subtle` | `rgba(255,255,255,.08)` | `modalBorder` / `generalBorder` |
| `--text-primary` | `#E6EDF3` | `colors.modalText` / `connectButtonText` |
| `--text-secondary` | `#8B949E` | `modalTextSecondary` / `closeButton` |
| `--text-muted` | `#6B7280` | `modalTextDim` |
| `--accent-cyan` | `#00E5FF` | `accentColor` / `selectedOptionBorder` |
| `--success` | `#34D399` | `connectionIndicator` |
| `--danger` | `#F87171` | `colors.error` |
| `--radius-lg` | `16px` | `radii.modal` |
| `--radius-md` | `12px` | `radii.actionButton` / `connectButton` / `menuButton` |
| `--shadow-glow-cyan` | `0 0 24px rgba(0,229,255,.25)` | `shadows.dialog` / `connectButton`（增强） |
| `--shadow-glow-violet` | `0 0 24px rgba(168,85,247,.25)` | `shadows.selectedWallet`（增强） |
