# wallet-connection-ui Specification

## Purpose
定义前端钱包连接层（RainbowKit 2.2.11）的行为契约：钱包库配置、连接/链切换/账户按钮、主题与 token 对齐、i18n、当前链 icon、以及 RainbowKit recent-tx 与自有 transactionBar 的共存边界。由 change `migrate-connectkit-to-rainbowkit` 建立（含归档前收尾：连接区改用官方 `<ConnectButton>`、默认渐变头像、TransactionBar 独立入口、header 样式经 `.rk-connect` 作用域 CSS 拉齐自有 Button）。

## Requirements

### Requirement: 钱包库配置经 RainbowKit getDefaultConfig 建立
系统 SHALL 用 `@rainbow-me/rainbowkit` 的 `getDefaultConfig` 建立 wagmi `Config`，传入 `appName`、必填 `projectId`、`chains`、`transports` 与 `ssr: false`，并 SHALL 在 app 顶层 import 一次 `@rainbow-me/rainbowkit/styles.css`。现有 `batch:true` transports、各链 Alchemy RPC override、以及 mainnet 仅供 ENS 解析的 RPC override SHALL 原样保留、行为无回归。

#### Scenario: config 透传现有 transports
- **WHEN** 应用初始化钱包配置
- **THEN** 每条链仍使用 `http(url, { batch: true })` transport，写交易前的多个 JSON-RPC 合并为一次 HTTP 往返（弹窗延迟不回退）

#### Scenario: 不再二次包 createConfig
- **WHEN** 读取 `getDefaultConfig(...)` 的返回值
- **THEN** 其本身即 wagmi `Config`，直接传给 `WagmiProvider`，不再经 `createConfig` 包裹

#### Scenario: 静态导出无 SSR
- **WHEN** `pnpm build` 静态导出（`output: 'export'`）
- **THEN** config 以 `ssr: false` 构建，build 成功、无 SSR 相关报错

### Requirement: 统一真实 projectId（删除本地条件分支）
系统 SHALL 始终向 `getDefaultConfig` 传入真实 `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`，SHALL 删除原 `NEXT_PUBLIC_ENABLE_WALLETCONNECT` 门控与「本地不传 projectId」的条件分支。projectId 为空时 SHALL 回退到 RainbowKit 内置 example 占位（`'YOUR_PROJECT_ID'`），避免 `getDefaultConfig` 在模块求值期因空 projectId 直接 throw 令 `/launch` 路由崩溃。WalletConnect connector SHALL 始终注册，并依赖其懒连接特性避免本地刷 relay 报错。

#### Scenario: 生产与本地一致传 projectId
- **WHEN** 应用在生产或本地（hardhat）启动
- **THEN** 钱包配置均使用同一真实 projectId，不存在 projectId 为 `undefined` 的分支

#### Scenario: 空 projectId 不崩溃
- **WHEN** 环境未配置 `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`（如新 clone 用空 `.env.example`）
- **THEN** 回退占位 projectId，`getDefaultConfig` 不 throw，`/launch` 路由与 build 正常（仅 WalletConnect 扫码不可用）

#### Scenario: 本地控制台无 wss 报错刷屏
- **WHEN** 本地开发用注入式钱包连接、不触发 WalletConnect 扫码
- **THEN** WalletConnect 保持懒连接、不主动连 `wss://relay.walletconnect.org`，控制台无持续 WebSocket failed 报错刷屏

### Requirement: 主题对齐 token 体系并增强品牌表达
系统 SHALL 用 RainbowKit `darkTheme()` 的深合并覆盖建立主题，将 `colors`/`radii`/`fonts` 字段映射到 tokens.css 的 CSS 变量（单一真源），并 SHALL 启用 ConnectKit 无法表达的增强面（弹窗辉光、独立遮罩、菜单项/选中态分级、字体统一）。RainbowKit 注入的样式 SHALL 限定在 `[data-rk]` 作用域，不污染站点 Tailwind/token 体系。

#### Scenario: 弹窗外观对齐 token
- **WHEN** 打开连接弹窗
- **THEN** 弹窗背景为 `--bg-elevated`(#101529)、文字为 `--text-primary`(#E6EDF3)、强调色为 cyan、圆角对齐 `--radius-lg`/`--radius-md`

#### Scenario: 品牌辉光增强
- **WHEN** 主题启用 `shadows.dialog` = `--shadow-glow-cyan`
- **THEN** 弹窗带品牌 cyan 辉光，与首页其它 glow 元素呼应

#### Scenario: 样式作用域隔离
- **WHEN** 站点页面与 RainbowKit 弹窗同屏渲染
- **THEN** RainbowKit 的 `styles.css` 仅作用于 `[data-rk]`，站点全局样式与弹窗内样式互不串扰

### Requirement: header 钱包区用官方 ConnectButton（链切换 + 账户 + 默认头像）
系统 SHALL 用 RainbowKit 官方 `<ConnectButton>`（非 Custom）渲染 header 钱包区，同时提供链切换入口（chain 段 → `openChainModal`）与账户入口（account 段，自带 RainbowKit 默认渐变头像，无 ENS 也有图）。`accountStatus` SHALL 为 `{largeScreen:'full', smallScreen:'avatar'}`（桌面头像+地址、窄屏只头像），`chainStatus` SHALL 为 `{largeScreen:'full', smallScreen:'icon'}`，`showBalance` SHALL 为 false，未连接态 `label` SHALL 走 i18n。系统 SHALL 移除 `blo` 依赖与自定义头像组件。

#### Scenario: 已连接显示默认头像 + 链切换入口
- **WHEN** 已连接钱包
- **THEN** header 显示官方账户按钮（含 RainbowKit 默认渐变头像 + 桌面地址）与官方链切换按钮（点击开 `openChainModal`）

#### Scenario: 桌面保留地址文字
- **WHEN** 桌面视口下已连接
- **THEN** 账户按钮显示 `displayName` 地址 chip（供 e2e connect helper 按地址判定连接）

#### Scenario: 未连接态 i18n
- **WHEN** 未连接
- **THEN** 官方 ConnectButton 渲染连接按钮，文案取 `label={t('connectWallet')}`，点击开连接 modal

### Requirement: header 官方按钮样式经 .rk-connect 作用域拉齐自有 Button
系统 SHALL 将官方 ConnectButton 包在 `.rk-connect` 容器内，并经该作用域的 CSS 覆盖把按钮拉齐站点自有 Button(secondary/sm)：高度 32px、`border-strong` 边框、字号约 0.75rem、hover/focus 的 cyan 边框·字色·辉光。覆盖 SHALL 限定 `.rk-connect`（不波及挂在 body 的 RainbowKit 弹窗），且 SHALL NOT 依赖 RainbowKit 编译生成的 vanilla-extract hash class（如 `ju367v*`，随版本变会静默失配）。

#### Scenario: 官方按钮与自有 Button 视觉拉齐
- **WHEN** header 同时渲染官方按钮与自有 TRANSACTIONS 按钮
- **THEN** 两者高度、背景、边框、字号一致；hover 均呈 cyan 边框+字色+辉光

#### Scenario: 覆盖不波及弹窗
- **WHEN** 打开 RainbowKit 连接/账户/链弹窗
- **THEN** 弹窗内按钮不受 `.rk-connect` 覆盖影响（弹窗 portal 在 `.rk-connect` 之外）

### Requirement: i18n locale 映射本站 7 真实 locale
系统 SHALL 将本站 7 个真实 locale（`en`/`fr`/`es`/`pt`/`ja`/`zh-CN`/`zh-HK`）映射到合法的 RainbowKit `Locale`，并经 `RainbowKitProvider` 的 `locale` prop 应用；未命中的 locale SHALL 回退 `en-US`。

#### Scenario: 切换语言弹窗文案随之切换
- **WHEN** 用户切换站点语言为任一支持 locale
- **THEN** RainbowKit 弹窗文案切换为对应语言（`en→en-US`、`fr→fr-FR`、`es→es`、`pt→pt-BR`、`ja→ja`、`zh-CN→zh-CN`、`zh-HK→zh-HK`）

#### Scenario: 不合法 locale 回退
- **WHEN** 站点 locale 未在映射表命中
- **THEN** RainbowKit 使用 `en-US` 文案，不报错

### Requirement: TransactionBar 拆为独立交易入口
系统 SHALL 将 TransactionBar 拆为独立的交易列表入口：触发器为交易图标（lucide `ReceiptText`）+ `aria-label="Transactions"` + pending 红点，不再显示链 icon / 链名（链身份由官方 ConnectButton 承担）。`getTxUrl(chainId, hash)` 生成区块浏览器链接、`watchChainId` 切链后 reload、localStorage 分桶、`checkTransactions` 重查、Popover/Sheet、清空 SHALL 全部保留不变。`chainBadge.js`（`CurrentChainIcon`）SHALL 删除。

#### Scenario: 触发器为纯交易入口
- **WHEN** 已连接钱包
- **THEN** TransactionBar 触发器显示交易图标 + `aria-label="Transactions"`，有 pending 时显示红点

#### Scenario: TransactionBar 其余逻辑不变
- **WHEN** 迁移完成
- **THEN** localStorage 分桶、`checkTransactions` 重查、pending 红点、Popover/Sheet、清空、`watchChainId` 切链 reload、交易列表区块浏览器链接全部行为如旧

### Requirement: RainbowKit recent-tx 与 transactionBar 独立共存
系统 SHALL 启用 `showRecentTransactions={true}`，并在 write.js 全站唯一写交易登记点旁，经 `useAddRecentTransaction()` 并排登记一行（`{ hash, description: req.functionName }`，包 try/catch 使断连时 throw 不污染主交易流程）。系统 SHALL NOT 改动 transactionBar 自有交易中枢的任何逻辑。两套交易记录 SHALL 独立并行（各自存储、各自状态推进、各自 UI 入口）。

#### Scenario: 同一笔交易两处都出现
- **WHEN** 用户发起一笔写交易拿到 hash
- **THEN** 该交易同时出现在 transactionBar 与 RainbowKit account modal，两处状态各自独立从 pending 推进到 success/failed

#### Scenario: RainbowKit 自行推进无需回报
- **WHEN** 交易被登记进 RainbowKit recent-tx
- **THEN** RainbowKit 内部监听 receipt 自动推进状态，代码不在 confirmed 后再调用 RainbowKit 更新；write.js 第二次 `setTransaction` 仅服务自有 transactionBar、保持原样

#### Scenario: 两套存储互不影响
- **WHEN** 用户清空 transactionBar 列表
- **THEN** RainbowKit recent-tx 列表不受影响（两套独立 localStorage 存储）

### Requirement: 钱包库迁移无回归面
系统 SHALL 不改动任何 wagmi hook 调用、合约读写逻辑、contract-read-caching 行为。`pnpm build`/`pnpm lint`/`pnpm test:run`/`pnpm e2e` SHALL 全部通过。e2e connect helper 的地址 chip 正则 SHALL 匹配 RainbowKit `formatAddress` 的截断格式（`0x` + 2 hex + `…` + 4 hex）。

#### Scenario: 单测全绿
- **WHEN** 运行 `pnpm test:run`
- **THEN** 全部单测通过；write.test.jsx mock `useAddRecentTransaction` 以脱离 RainbowKitProvider

#### Scenario: e2e 自动连接不受影响
- **WHEN** 运行 `pnpm e2e`
- **THEN** EIP-6963 自动连接与连接按钮 fallback 路径全绿（connect helper 地址 chip 正则已适配 RainbowKit 2-hex 截断）

#### Scenario: 无残留引用
- **WHEN** 迁移完成后 `grep -rn "connectkit\|from 'blo'\|from \"blo\"" src/`
- **THEN** 无任何匹配结果
