## Context

interface 仓前端钱包连接层目前依赖 `connectkit@1.8.2`，与 `wagmi 2.13` / `viem 2.21` 协作。ConnectKit 在 [layout.js](../../../src/app/launch/layout.js) 配置 `getDefaultConfig` + `createConfig` + `ConnectKitProvider`，并在 3 个文件、5 个符号处被用到：

| 文件 | 当前符号 |
|---|---|
| `launch/layout.js` | `getDefaultConfig` / `ConnectKitProvider`（`mode`/`customTheme`/`options.customAvatar`/`options.language`）+ `blo` 自定义头像 |
| `launch/components/connectKitButtonCustom.js` | `ConnectKitButton.Custom` + `Avatar` |
| `launch/components/transactionBar.js` | `ChainIcon`（line 6 import + line 114 用） |

其余 20+ 文件用的是 wagmi hooks，与钱包库无关。约束（决策方已确认）：① 样式保持现有风格并借 RainbowKit 更细主题面增强；② wagmi 留 2.x（RainbowKit 2.2.11 peer dep `wagmi ^2.9.0`，不支持 wagmi 3）；③ 不动 transactionBar 自有交易中枢，但启用 RainbowKit recent-tx 共存；④ ChainIcon 改用 RainbowKit「当前链」icon；并追加：统一真实 projectId、头像用默认、测试网 icon 不特殊处理、启用 `showRecentTransactions`。

所有 RainbowKit API 形状均直接核验自已发布的 2.2.11 类型定义与上游 locale 源（非记忆）。逐文件代码细节见 [doc/rainbowkit-migration-plan.md](../../../doc/rainbowkit-migration-plan.md)。

## Goals / Non-Goals

**Goals:**
- 用 RainbowKit 2.2.11 完整替换 ConnectKit，保持现有钱包连接 UX 与 token 视觉风格。
- 借更细的 `ThemeVars` 增强品牌表达（弹窗辉光 / 遮罩 / 菜单分级 / 字体统一）。
- 启用 RainbowKit recent-tx 与既有 transactionBar **零冲突共存**。
- 覆盖本站 7 个真实 locale 的 i18n 弹窗文案。
- 现有 `batch:true` transports、各链 Alchemy RPC override、写交易性能优化全部无回归。

**Non-Goals:**
- 升级 wagmi 到 3.x（明确取舍，待 RainbowKit 支持后再统一升）。
- 改动 transactionBar 的存储 / 状态推进 / Popover-Sheet UI（除替换 ChainIcon 渲染源）。
- 改动任何 wagmi hook 调用、合约读写、contract-read-caching 行为。
- 自定义头像 / 测试网补图标（按决策用默认行为）。

## Decisions

### D1：用 RainbowKit `getDefaultConfig` 取代 `getDefaultConfig + createConfig`
RainbowKit 的 `getDefaultConfig` 直接返回 wagmi `Config`（不再 `createConfig` 包一层），并透传 wagmi `CreateConfigParameters`，故现有 `transports`（`batch:true`）可原样传入。`ssr: false`（静态导出无 SSR）。
- **备选**：手动 `connectorsForWallets` 拼 connector 列表。**否决**——更繁琐，且 `getDefaultConfig` 已含 injected + WalletConnect + Rainbow 等默认钱包，满足需求。

### D2：统一真实 projectId，删除本地条件分支（行为变更）
RainbowKit `projectId` 必填。统一传 `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`，删除原 `NEXT_PUBLIC_ENABLE_WALLETCONNECT` 门控（原意是本地不注册 WC connector 避免刷 `wss://relay.walletconnect.org` 报错）。
- **依据**：RainbowKit WC 为**懒连接**（不点扫码不主动连 relay），本地通常不刷错；统一传值最简洁，去掉占位/条件分支。
- **备选（保留为退路，非默认）**：按 env 构建两套 config，或用 `wallets` 参数本地剔除 WC（`connectorsForWallets` 仅留 injected）。仅当验收实测本地刷 wss 报错时启用。

### D3：主题用 `darkTheme()` 深合并覆盖，token 作单一真源
`darkTheme()` 返回普通对象，逐字段深合并覆盖。`colors`/`radii` 用 `var(--*)`（CSS 变量在 `:root`，能被 `[data-rk]` 作用域继承），保持 token 单一真源；`accentColor`/`accentColorForeground` 等 `darkTheme()` 入参用字面值（这些在生成阶段消费，不接受 `var()`）。深合并用 `lodash.merge`（或自写 5 行免依赖）。
- **增强面**（ConnectKit 做不到）：`shadows.dialog`=`--shadow-glow-cyan`、`modalBackdrop` 独立遮罩、`menuItemBackground`/`selectedWallet` 分级、`fonts.body` 接 geist。
- **备选**：直接覆盖 RainbowKit CSS 变量。**否决**——对象主题是官方一等公民，类型可核验，比覆盖内部 CSS 变量稳。

### D4：连接按钮 `ConnectButton.Custom` + 保留自有 `Button`
render-prop 字段平移：`isConnected`→由 `account && chain && mounted` 推断、`show`→`openConnectModal`/`openAccountModal`、`address`→`account.address`、`truncatedAddress`→`account.displayName`。保留 `mounted` 守卫（RainbowKit 官方推荐，静态导出下避免 hydration 前渲染连接态）。
- **备选**：非-Custom `<ConnectButton accountStatus="avatar" />`。**否决**——会丢现有 `Button` 组件样式。

### D5：头像用 RainbowKit 默认（删 `blo`）
不传 `avatar` prop → ENS 头像优先，无则默认图案。header 按钮用 `account.ensAvatar`（RainbowKit 已解析）或 lucide 图标占位。`blo` 全站仅 layout.js 两处使用，移除头像后无残留，安全删依赖。

### D6：ChainIcon → `CurrentChainIcon`（信任 `chain.hasIcon`）
新建轻量 `chainBadge.js`，经 `ConnectButton.Custom` 读 `chain.{hasIcon, iconUrl, iconBackground, name}`。`hasIcon=false`（测试网/hardhat）时不渲染图标——transactionBar 既有的链名文字（桌面端 `chainName`）承担识别。`<CurrentChainIcon>` 渲染「当前已连接链」，与旁边 `chainName` 同源、语义一致。
- **注意语义偏移（已接受）**：旧 `<ChainIcon id={chainId}>` 按 transactionBar 传入的 `chainId` 渲染；新组件渲染 RainbowKit 的「当前连接链」。二者在本站同源（transactionBar 的 `chainId = config.state.chainId` 即当前链），故等价。

### D7：recent-tx 与 transactionBar 双轨独立共存
`showRecentTransactions={true}` 仅开 UI 能力，列表内容需经 `useAddRecentTransaction()` 主动登记；登记后 RainbowKit 自行监听 receipt 推进状态（无需回报）。接入点是 [write.js:84](../../../src/app/launch/hooks/write.js#L84) —— 全站写交易拿到 hash 的唯一登记处，紧挨现有 `setTransaction(...)` 并排加 `addRecentTransaction({ hash: tx, description: req.functionName })` 一行。两套记录独立：各自 localStorage、各自状态推进、各自 UI 入口。
- **关键约束**：**不**在交易 confirmed 后再调 RainbowKit 更新（内部已监听）；write.js 第二次 `setTransaction`（line 106）只服务自有 transactionBar，原样保留。

### D8：i18n 映射本站 7 真实 locale
本站真实 locale（核验自 [i18nLocale.js](../../../src/app/hooks/i18nLocale.js) 与 `messages/`）= `en/fr/es/pt/ja/zh-CN/zh-HK`。映射到 RainbowKit `Locale`（核验自上游 2.2.11 locale 源）：

| 站点 locale | RainbowKit Locale |
|---|---|
| `en` | `en-US` |
| `fr` | `fr-FR` |
| `es` | `es`（RainbowKit 无 `es-ES`，有 `es`/`es-419`） |
| `pt` | `pt-BR`（RainbowKit 无裸 `pt-PT`，`pt`/`pt-BR` 可用） |
| `ja` | `ja`（或 `ja-JP`） |
| `zh-CN` | `zh-CN` |
| `zh-HK` | `zh-HK` |

未命中回退 `en-US`。⚠️ 旧 `connectKitLanguage` 用 `es-ES`/`fr-FR`/`pt-BR`/`ja-JP`，迁移时 `es-ES` 须改 `es`（RainbowKit 无 `es-ES`）。⚠️ 旧 map 把 `zh-HK`（繁中）错落 `zh-CN`（简中）—— 本次顺带修正为 `zh-HK→zh-HK`，繁体用户首次拿到正确弹窗文案。

## Risks / Trade-offs

- [wagmi 锁 2.x（不支持 wagmi 3）] → 明确取舍，决策已接受；未来 RainbowKit 支持 wagmi 3 后统一升。
- [统一真实 projectId 后本地注册 WC connector，可能刷 relay 报错] → WC 懒连接通常无碍；验收须确认本地控制台无 wss 报错刷屏；若刷错走 D2 退路（按 env 两套 config / `wallets` 剔除 WC）。
- [RainbowKit `styles.css` 与 Tailwind v4 / 全局样式冲突] → RK 样式限定 `[data-rk]` 作用域，理论隔离；验收重点看弹窗内外无串扰。
- [recent-tx 与 transactionBar 状态显示不一致引困惑] → 两套本就独立各自正确推进；`description` 同源 `functionName`；必要时文案区分入口语义。
- [i18n locale key 与 RainbowKit `Locale` 不对应（尤其 `es`）] → 映射表已逐 key 核验上游源、缺失回退 `en-US`；验收逐语言核对弹窗文案切换。
- [单测/e2e 隐式依赖 ConnectKit DOM] → 单测夹具不含 ConnectKit（已核）；若 e2e connect helper 依赖弹窗文案/结构需小调 [e2e/helpers/connect.js](../../../e2e/helpers/connect.js)。

## Migration Plan

1. 独立分支（如 `feature/migrate-to-rainbowkit`）。
2. `pnpm remove connectkit blo && pnpm add @rainbow-me/rainbowkit lodash.merge`。
3. layout.js：import `styles.css` + 重写 config（D1/D2）+ Provider（D3 主题 / D5 不传 avatar / D7 `showRecentTransactions` / D8 locale）+ 删 `blo`/`MyAvatar`/`ckCustomTheme`/`connectKitLanguage`/WC 条件分支。
4. 新建 `connectWalletButton.js`（D4），改 template.js 三处引用，删旧 `connectKitButtonCustom.js`。
5. write.js：加 `useAddRecentTransaction` + line 84 旁登记一行（D7），不动 transactionBar。
6. 新建 `chainBadge.js`（D6），改 transactionBar.js 仅图标 import + line 114 一处。
7. `grep -rn "connectkit\|from 'blo'\|from \"blo\"" src/` 确认无残留。
8. 跑验收清单（specs 的 scenarios + build/lint/test/e2e）。
9. 视觉微调主题增强项（cyan 辉光是否保留，验收阶段拍板，非阻塞）。

**回退**：纯表现层 + 1 依赖替换，无合约/无数据迁移，`git revert` 单分支完全回退。

## Open Questions

- 弹窗是否保留 cyan 辉光（`shadows.dialog`）—— 验收阶段视觉拍板，默认建议保留（呼应首页其它 glow），过重则置 `'none'`。非阻塞。
- 深合并工具：`lodash.merge`（多 1 依赖）vs 自写 5 行 deep-merge（免依赖）—— 实施时择一，倾向自写免依赖。
