## ADDED Requirements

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
系统 SHALL 始终向 `getDefaultConfig` 传入真实 `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`，SHALL 删除原 `NEXT_PUBLIC_ENABLE_WALLETCONNECT` 门控与「本地不传 projectId」的条件分支。WalletConnect connector SHALL 始终注册，并依赖其懒连接特性避免本地刷 relay 报错。

#### Scenario: 生产与本地一致传 projectId
- **WHEN** 应用在生产或本地（hardhat）启动
- **THEN** 钱包配置均使用同一真实 projectId，不存在 projectId 为 `undefined` 的分支

#### Scenario: 本地控制台无 wss 报错刷屏
- **WHEN** 本地开发用注入式钱包连接、不触发 WalletConnect 扫码
- **THEN** WalletConnect 保持懒连接、不主动连 `wss://relay.walletconnect.org`，控制台无持续 WebSocket failed 报错刷屏

### Requirement: 主题对齐 token 体系并增强品牌表达
系统 SHALL 用 RainbowKit `darkTheme()` 的深合并覆盖建立主题，将 `colors`/`radii` 字段映射到 [tokens.css](../../../../src/app/styles/tokens.css) 的 CSS 变量（单一真源），并 SHALL 启用 ConnectKit 无法表达的增强面（弹窗辉光、独立遮罩、菜单项/选中态分级、字体统一）。RainbowKit 注入的样式 SHALL 限定在 `[data-rk]` 作用域，不污染站点 Tailwind/token 体系。

#### Scenario: 弹窗外观对齐 token
- **WHEN** 打开连接弹窗
- **THEN** 弹窗背景为 `--bg-elevated`(#101529)、文字为 `--text-primary`(#E6EDF3)、强调色为 cyan、圆角对齐 `--radius-lg`/`--radius-md`

#### Scenario: 品牌辉光增强
- **WHEN** 主题启用 `shadows.dialog` = `--shadow-glow-cyan`
- **THEN** 弹窗带品牌 cyan 辉光，与首页其它 glow 元素呼应（验收期可置 `'none'` 回归朴素，不影响功能）

#### Scenario: 样式作用域隔离
- **WHEN** 站点页面与 RainbowKit 弹窗同屏渲染
- **THEN** RainbowKit 的 `styles.css` 仅作用于 `[data-rk]`，站点全局样式与弹窗内样式互不串扰

### Requirement: 连接按钮三态由 ConnectButton.Custom 驱动
系统 SHALL 用 `ConnectButton.Custom` render-prop 实现连接按钮，复用站点自有 `Button` 组件样式，并 SHALL 保留 `mounted` 守卫避免 hydration 前渲染连接态。按钮 SHALL 区分未挂载、未连接、已连接三态。

#### Scenario: 未挂载态
- **WHEN** `mounted` 为 false（hydration 前）
- **THEN** 渲染一个不可见的占位按钮（`aria-hidden` + `opacity:0`），不暴露连接态

#### Scenario: 未连接态
- **WHEN** 已挂载且无 `account`/`chain`
- **THEN** 渲染 primary 按钮，含钱包图标 + i18n `connectWallet` 文案，点击触发 `openConnectModal`

#### Scenario: 已连接态
- **WHEN** 已挂载且 `account` 与 `chain` 均存在
- **THEN** 渲染 secondary 按钮，桌面端显示 `account.displayName`（自动截断/ENS 名），点击触发 `openAccountModal`

### Requirement: 头像使用 RainbowKit 默认渲染
系统 SHALL 不向 `RainbowKitProvider` 传 `avatar` prop，使用 RainbowKit 内置默认头像（ENS 头像优先，无则默认图案）。系统 SHALL 移除 `blo` 依赖与自定义头像组件。header 连接按钮 SHALL 用 `account.ensAvatar`（有则）或 lucide 图标占位，不再生成 blockie。

#### Scenario: account modal 默认头像
- **WHEN** 已连接钱包并打开 account modal
- **THEN** 显示 RainbowKit 默认头像（有 ENS 头像则用之）

#### Scenario: header 按钮头像占位
- **WHEN** 已连接但无 ENS 头像
- **THEN** header 按钮显示 lucide 图标占位，不调用 `blo`，`blo` 依赖已从 package.json 移除且全站无残留引用

### Requirement: i18n locale 映射本站 7 真实 locale
系统 SHALL 将本站 7 个真实 locale（`en`/`fr`/`es`/`pt`/`ja`/`zh-CN`/`zh-HK`）映射到合法的 RainbowKit `Locale`，并经 `RainbowKitProvider` 的 `locale` prop 应用；未命中的 locale SHALL 回退 `en-US`。

#### Scenario: 切换语言弹窗文案随之切换
- **WHEN** 用户切换站点语言为任一支持 locale
- **THEN** RainbowKit 弹窗文案切换为对应语言（`en→en-US`、`fr→fr-FR`、`es→es`、`pt→pt-BR`、`ja→ja`、`zh-CN→zh-CN`、`zh-HK→zh-HK`）

#### Scenario: 不合法 locale 回退
- **WHEN** 站点 locale 未在映射表命中
- **THEN** RainbowKit 使用 `en-US` 文案，不报错

### Requirement: 当前链 icon 渲染（测试网不特殊处理）
系统 SHALL 新建 `CurrentChainIcon` 组件，经 `ConnectButton.Custom` 的 `chain.{hasIcon, iconUrl, iconBackground, name}` 渲染当前已连接链的官方 icon，取代 ConnectKit 的 `ChainIcon`。当 `hasIcon` 为 false（测试网/hardhat）时 SHALL 不渲染图标，由 transactionBar 既有链名文字承担识别。此为对 transactionBar 的唯一改动（替换图标 import + 一处用法），其余逻辑 SHALL 不变。

#### Scenario: 主网显示官方 icon
- **WHEN** 当前连接链为 `arbitrum` 或 `base`
- **THEN** transactionBar 显示该链的 RainbowKit 内置 icon

#### Scenario: 测试网不显示图标
- **WHEN** 当前连接链为 `arbitrumSepolia`/`baseSepolia`/`hardhat`（`hasIcon=false`）
- **THEN** 不渲染图标，桌面端链名文字仍显示（识别不丢）

#### Scenario: transactionBar 其余逻辑不变
- **WHEN** 迁移完成
- **THEN** transactionBar 的 localStorage 分桶、`checkTransactions` 重查、pending 红点、Popover/Sheet、清空、链切换 reload 全部行为如旧

### Requirement: RainbowKit recent-tx 与 transactionBar 独立共存
系统 SHALL 启用 `showRecentTransactions={true}`，并在 [write.js](../../../../src/app/launch/hooks/write.js) 全站唯一写交易登记点旁，经 `useAddRecentTransaction()` 并排登记一行（`{ hash, description: req.functionName }`）。系统 SHALL NOT 改动 transactionBar 自有交易中枢的任何逻辑。两套交易记录 SHALL 独立并行（各自存储、各自状态推进、各自 UI 入口）。

#### Scenario: 同一笔交易两处都出现
- **WHEN** 用户发起一笔写交易拿到 hash
- **THEN** 该交易同时出现在 transactionBar 与 RainbowKit account modal，两处状态各自独立从 pending 推进到 success/failed

#### Scenario: RainbowKit 自行推进无需回报
- **WHEN** 交易被登记进 RainbowKit recent-tx
- **THEN** RainbowKit 内部监听 receipt 自动推进状态，代码不在 confirmed 后再调用 RainbowKit 更新；write.js 第二次 `setTransaction` 仅服务自有 transactionBar、保持原样

#### Scenario: 两套存储互不影响
- **WHEN** 用户清空 transactionBar 列表
- **THEN** RainbowKit recent-tx 列表不受影响（两套独立 localStorage 存储）

#### Scenario: pending 视觉反馈并存
- **WHEN** 有 pending 交易
- **THEN** RainbowKit 连接按钮显示转圈与 transactionBar 红点并存、不冲突

### Requirement: 钱包库迁移无回归面
系统 SHALL 不改动任何 wagmi hook 调用、合约读写逻辑、contract-read-caching 行为、单测夹具与 e2e 自动连接路径。`pnpm build`/`pnpm lint`/`pnpm test:run`/`pnpm e2e` SHALL 全部通过。

#### Scenario: 单测夹具不受影响
- **WHEN** 运行 `pnpm test:run`
- **THEN** 单测夹具（裸 `createConfig`，不含钱包库）全绿，无对 connectkit 的残留依赖

#### Scenario: e2e 自动连接不受影响
- **WHEN** 运行 `pnpm e2e`
- **THEN** EIP-6963 自动连接与连接按钮 fallback 路径全绿（如 connect helper 依赖弹窗文案/结构则小调 helper）

#### Scenario: 无残留引用
- **WHEN** 迁移完成后 `grep -rn "connectkit\|from 'blo'\|from \"blo\"" src/`
- **THEN** 无任何匹配结果
