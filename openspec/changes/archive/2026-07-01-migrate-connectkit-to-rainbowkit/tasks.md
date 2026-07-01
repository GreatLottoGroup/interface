## 1. 准备

- [x] 1.1 开独立分支 `feature/migrate-to-rainbowkit`
- [x] 1.2 `pnpm remove connectkit blo && pnpm add @rainbow-me/rainbowkit`（深合并工具：自写 5 行 `deepMerge` 免依赖，未装 lodash.merge）
- [x] 1.3 确认 `wagmi`/`viem`/`@tanstack/react-query` 版本未变动

## 2. layout.js 重写

- [x] 2.1 顶部 import `@rainbow-me/rainbowkit/styles.css`
- [x] 2.2 `getDefaultConfig`（connectkit → rainbowkit）：传 `appName`/`projectId`(真实)/`chains`/`transports`/`ssr:false`，去掉 `createConfig` 包裹；保留各链 Alchemy RPC override 与 mainnet ENS RPC override
- [x] 2.3 删除 `NEXT_PUBLIC_ENABLE_WALLETCONNECT` 门控与「本地不传 projectId」条件分支，统一传真实 `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`；并加空值兜底 `|| 'YOUR_PROJECT_ID'`（RainbowKit example-id 旁路）防模块求值期硬崩（code review round 2）
- [x] 2.3b 同步 `.env.example`：`NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` 注释改为「始终必填」+ 空值回退说明，标注 `NEXT_PUBLIC_ENABLE_WALLETCONNECT` 已废弃
- [x] 2.4 建 `greatLottoTheme`：`darkTheme()` 深合并覆盖，`colors`/`radii` 映射 tokens.css；启用增强面（`shadows.dialog`/`connectButton` cyan 辉光 / `selectedWallet` violet 辉光 / `modalBackdrop` / 菜单项·选中态分级）。注：`fonts.body` geist 为 plan §4 标注的可选项，本次未加（可后续视觉拍板时补）
- [x] 2.5 建 `rainbowKitLocale` 映射本站 7 locale（en→en-US / fr→fr-FR / es→es / pt→pt-BR / ja→ja / zh-CN→zh-CN / zh-HK→zh-HK），缺失回退 en-US；删旧 `connectKitLanguage`
- [x] 2.6 `ConnectKitProvider` → `RainbowKitProvider`：传 `theme`/`locale`/`showRecentTransactions={true}`/`modalSize="compact"`；不传 `avatar`
- [x] 2.7 删除 `blo` import、`MyAvatar`、`ckCustomTheme`

## 3. 连接按钮

- [x] 3.1 新建 `src/app/launch/components/connectWalletButton.js`：`ConnectButton.Custom`，三态（mounted 占位 / 未连接 openConnectModal / 已连接 openAccountModal + displayName + ensAvatar 或图标占位）
- [x] 3.2 改 [template.js](../../../src/app/launch/template.js) 三处引用（line 11 import + line 66/86/90 用法）`ConnectKitButtonCustom` → `ConnectWalletButton`
- [x] 3.3 删除旧 `connectKitButtonCustom.js`

## 4. ChainIcon

- [x] 4.1 新建 `src/app/launch/components/chainBadge.js`：`CurrentChainIcon`，经 `ConnectButton.Custom` 读 `chain.{hasIcon,iconUrl,iconBackground,name}`，`hasIcon=false` 不渲染
- [x] 4.2 改 [transactionBar.js](../../../src/app/launch/components/transactionBar.js)：删 `import { ChainIcon } from 'connectkit'`，改 line 114 `<ChainIcon id={chainId} />` → `<CurrentChainIcon size={20} />`；其余逻辑不动

## 5. recent-tx 共存

- [x] 5.1 [write.js](../../../src/app/launch/hooks/write.js) 加 `import { useAddRecentTransaction }` + `const addRecentTransaction = useAddRecentTransaction()`
- [x] 5.2 在 `if(tx){...}` 块内紧挨 `setTransaction(...)` 后加 `addRecentTransaction({ hash: tx, description: req.functionName })`（包 try/catch 防断连 throw 污染主流程，code review round 2）；不改 transactionBar、不在 confirmed 后再调 RainbowKit

## 6. 清理与验收

- [x] 6.1 `grep -rn "connectkit\|from 'blo'\|from \"blo\"" src/` 确认无功能残留（仅历史注释提及）
- [x] 6.2 `pnpm build` 静态导出成功、无 SSR 报错（27 路由全 prerender）
- [x] 6.3 `pnpm lint` 通过（仅 pre-existing img/hook 警告）
- [x] 6.4 `pnpm test:run` 全绿（374/374）；`write.test.jsx` mock `useAddRecentTransaction` 修挂钩
- [x] 6.5 `pnpm e2e` 全绿（12/12 通过）。已小调 [e2e/helpers/connect.js](../../../e2e/helpers/connect.js)：地址 chip 正则从 `/0x[0-9a-fA-F]{4}/`（ConnectKit 截 4 hex `0xf39F…2266`）改为 `/0x[0-9a-fA-F]{2}/`（RainbowKit formatAddress 截 2 hex `0xf3…2266`）——design R6 预测的唯一 e2e 适配点
> 以下 6.6–6.10 为**人工浏览器/视觉验收**，用户已在真实浏览器逐项确认通过（2026-07-01）：
- [x] 6.6 本地（hardhat）：真实 projectId 下控制台无 wss relay 报错刷屏
- [x] 6.7 弹窗外观对齐 token（背景/文字/cyan/圆角/辉光）；逐语言核对弹窗文案切换
- [x] 6.8 注入式钱包正常连接 + WalletConnect 可用 + 钱包列表正常。⚠️ 后续微调：header 连接区改用官方 `<ConnectButton>`（自带默认渐变头像 + 官方链切换按钮），取代原 `ConnectButton.Custom` + 自有 Button（见下方「后续微调」段）
- [x] 6.9 recent-tx 共存：一笔交易两处都出现、各自状态独立推进；清空 transactionBar 不影响 RainbowKit 列表
- [x] 6.10 transactionBar 功能如旧（红点、列表、清空、链切换 reload、移动 Sheet + 桌面 Popover）。⚠️ 后续微调：链身份（icon/名/切换）移交官方 ConnectButton，TransactionBar 拆为**独立交易图标入口**（`aria-label="Transactions"` + ReceiptText 图标），不再显示链 icon/链名；`CurrentChainIcon`/`chainBadge.js` 已删。连接/断连、地址 chip、写交易 pending→success 由 `pnpm e2e` 13/13 覆盖

## 7. 收尾

- [x] 7.1 视觉微调主题增强项：cyan 辉光**保留**（用户 2026-07-01 浏览器确认）
- [x] 7.2 `.env.example` 已更新（2.3b）；如有独立部署文档（README/部署 runbook）补 `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` 必填 + 废弃 `NEXT_PUBLIC_ENABLE_WALLETCONNECT`（仓内未见独立文档，.env.example 即真源）
- [x] 7.3 自检 + 代码 review（3 轮独立子代理，round 2 修 projectId 崩溃 + recent-tx throw，round 3 收敛）；合并待用户决定

## 8. 后续微调（2026-07-01，浏览器验收后）

> 用户实测反馈引发的 header 钱包区调整，是对迁移 D4（连接按钮 Custom+自有 Button）/D5（不做自定义头像）的**有意修正**，非新 change。

- [x] 8.1 `connectWalletButton.js` 改用官方 `<ConnectButton>`（`accountStatus={largeScreen:'full',smallScreen:'avatar'}` / `chainStatus={largeScreen:'full',smallScreen:'icon'}` / `showBalance={false}` / `label` 走 i18n）——一次满足「RainbowKit 默认渐变头像」+「官方链切换按钮」；放弃自有 Button 样式（颜色已由 greatLottoTheme token 对齐）
- [x] 8.2 `transactionBar.js` 拆为独立交易入口：trigger 去链 icon/链名，改 `ReceiptText` 图标 + `aria-label="Transactions"` + 保留 pending 红点；清理 dead `chainName`/`chains` import；`getTxUrl`/`watchChainId`/Popover-Sheet 全保留
- [x] 8.3 删除 `chainBadge.js`（`CurrentChainIcon` 拆分后无引用）
- [x] 8.4 e2e #12 txbar trigger 定位从 `/hardhat/i` 改 `aria-label="Transactions"`
