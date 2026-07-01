## Why

钱包连接层当前用 `connectkit@1.8.2`，主题面（仅 body 背景 / 按钮 / focus 色）粒度粗，无法表达本站 token 体系里的辉光、遮罩、菜单项分级等品牌元素，且头像、locale 等都得自行包接。RainbowKit 2.2.11（peer dep `wagmi ^2.9.0`，与现有 wagmi 2.x 兼容）提供更细的 `ThemeVars`（colors/shadows/radii/blurs/fonts 逐字段覆盖）、内置 7+ 语言 locale、内置头像与最近交易能力，可在保持现有视觉风格的前提下进一步增强，并减少自维护代码。本次为纯前端表现层迁移，无合约 / 无数据迁移。

完整调研与逐文件迁移细节见 [doc/rainbowkit-migration-plan.md](../../../doc/rainbowkit-migration-plan.md)（所有 RainbowKit API 形状均直接读自已发布的 2.2.11 类型定义）。

## What Changes

- **依赖替换**：移除 `connectkit@1.8.2` 与 `blo@^1.1.1`（自定义头像唯一用途，随头像改默认一并移除）；新增 `@rainbow-me/rainbowkit@^2.2.11` 与一个深合并工具（`lodash.merge` 或自写 5 行 deep-merge）。`wagmi`/`viem`/`@tanstack/react-query` **保持不动**。
- **layout.js 重写连接层**：`getDefaultConfig`（connectkit → rainbowkit，直接返回 wagmi Config，不再 `createConfig` 包一层；现有 `batch:true` transports 与各链 Alchemy RPC override、mainnet 仅供 ENS 的 RPC override 全部原样保留）；Provider `ConnectKitProvider` → `RainbowKitProvider`；顶层 import 一次 `@rainbow-me/rainbowkit/styles.css`。
- **统一真实 projectId**（**BREAKING**：本地开发行为变更）：删除「本地开发不传 projectId / `NEXT_PUBLIC_ENABLE_WALLETCONNECT` 条件分支」逻辑，统一传真实 `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`（RainbowKit `projectId` 必填）。本地也会注册 WalletConnect connector（懒连接，通常不刷 relay 错；验收须确认本地无 wss 报错刷屏，退路见 design）。
- **主题对齐 + 增强**：用 `darkTheme()` 深合并覆盖映射到 [tokens.css](../../../src/app/styles/tokens.css)（背景 / 文字 / 强调 / 圆角逐字段对齐），并启用 ConnectKit 做不到的增强面：弹窗品牌 cyan 辉光（`shadows.dialog`）、遮罩调校（`modalBackdrop`）、菜单项 / 选中态分级、字体统一。
- **连接按钮**：`ConnectKitButton.Custom` → `ConnectButton.Custom`（render-prop 字段名平移：`isConnected`→`account`/`chain`/`mounted` 推断、`show`→`openConnectModal`/`openAccountModal`、`truncatedAddress`→`account.displayName`）；保留现有 `Button` 组件样式与 `mounted` 守卫。
- **头像用默认**：删除 `customAvatar`/`MyAvatar`/`blo`，用 RainbowKit 内置默认头像；header 按钮用 `account.ensAvatar` 或图标占位。
- **ChainIcon 改用当前链 icon**：`connectkit` 的 `<ChainIcon id={chainId}>` → 经 `ConnectButton.Custom` 的 `chain.iconUrl` 新建 `CurrentChainIcon`；测试网 / hardhat `hasIcon=false` 时不渲染图标（默认行为，由既有链名文字承担识别）。
- **recent-tx 与 transactionBar 共存**：启用 `showRecentTransactions`，在 write.js 唯一登记点旁并排加一行 `useAddRecentTransaction`；**transactionBar 自有持久化交易中枢一行不改**，两套交易记录独立并行。
- **i18n locale 映射**：`connectKitLanguage` → `rainbowKitLocale`，映射本站 7 个真实 locale（`en/fr/es/pt/ja/zh-CN/zh-HK`）到 RainbowKit `Locale`（`en-US`/`fr-FR`/`es`/`pt-BR`/`ja`/`zh-CN`/`zh-HK`），缺失回退 `en-US`。

## Capabilities

### New Capabilities
- `wallet-connection-ui`: 钱包连接层的行为契约 —— 钱包库配置（projectId / chains / transports / SSR）、连接按钮的连接/已连接/未挂载三态、主题与 token 对齐、i18n locale 映射、当前链 icon 渲染、RainbowKit recent-tx 与自有 transactionBar 的共存边界。

### Modified Capabilities
<!-- 无现存 capability 的 REQUIREMENTS 变更：transactionBar 的自有逻辑、wagmi hooks、contract-read-caching 行为均保持不变（仅替换 ChainIcon 渲染源 + 并排登记一行 recent-tx，不改其要求）。 -->

## Impact

- **依赖**：`package.json` —— 移除 `connectkit`/`blo`，新增 `@rainbow-me/rainbowkit`（+ 深合并工具）；`pnpm remove connectkit blo && pnpm add @rainbow-me/rainbowkit lodash.merge`。
- **代码**（4 改 + 2 新建 + 1 引用改名）：
  - 改 [src/app/launch/layout.js](../../../src/app/launch/layout.js)（config / Provider / 主题 / locale / 删头像与 WC 条件分支）
  - 删 [src/app/launch/components/connectKitButtonCustom.js](../../../src/app/launch/components/connectKitButtonCustom.js)，新建 `connectWalletButton.js`
  - 改 [src/app/launch/template.js](../../../src/app/launch/template.js) 三处按钮引用（line 11/66/86/90）
  - 新建 `src/app/launch/components/chainBadge.js`，改 [src/app/launch/components/transactionBar.js](../../../src/app/launch/components/transactionBar.js) 仅 ChainIcon import + line 114 一处
  - 改 [src/app/launch/hooks/write.js](../../../src/app/launch/hooks/write.js) 加 `useAddRecentTransaction` 并在 line 84 旁登记一行
- **环境变量**：`NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` 改为始终必填（不再受 `NEXT_PUBLIC_ENABLE_WALLETCONNECT` 门控）；`NEXT_PUBLIC_ENABLE_WALLETCONNECT` 可废弃。
- **不动**：`transactions.js` 交易中枢、transactionBar 除图标外全部逻辑、所有 wagmi hooks（`useAccount`/`useChainId`/`useConfig`/`writeContract`…）、单测夹具 [renderWithProviders.jsx](../../../test/renderWithProviders.jsx)（裸 `createConfig`，不含钱包库）、e2e EIP-6963 自动连接。
- **回退**：单分支表现层改动，`git revert` 即可完全回退；建议独立分支实施（如 `feature/migrate-to-rainbowkit`）。
