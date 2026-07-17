# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

> **工作区协调层**：本仓属于 GreatLottoGroup 4 仓工作区。跨仓需求 / 流水线 / 共享知识库见 `@see` [../.claude-workspace/CLAUDE.md](../.claude-workspace/CLAUDE.md)（知识库索引 [../.claude-workspace/knowledge/index.md](../.claude-workspace/knowledge/index.md)）。合约 ↔ 前端的 3 个不显然约定见 [../.claude-workspace/knowledge/architecture/contract-frontend-bridge.md](../.claude-workspace/knowledge/architecture/contract-frontend-bridge.md)。
>
> **superpower × OpenSpec 路径覆盖**：`writing-plans` 的 plan 落 `openspec/changes/<id>/design.md` 与 `tasks.md`（覆盖默认 `docs/superpowers/...`）；`requesting-code-review` / `/flow-review-spec` 笔记落 `openspec/changes/<id>/review.md`。三道 review 门：方案(`/flow-review-spec`) → 代码(`requesting-code-review`) → 安全(`/security-review`，前端仓可按需)。

## 常用命令

```bash
pnpm dev                                     # 本地开发（HTTP，先跑 gen-docs 再 `next dev -H 0.0.0.0`，局域网可访问）
pnpm dev:https                               # 本地开发（HTTPS，证书在 ./certificates；`next dev --experimental-https`）
pnpm reveal:local                            # 本地链手动开奖（替 Pyth keeper 触发 mockReveal，见下）
pnpm reveal:local -- --watch                 # 守护模式：轮询自动 reveal（draw 后数秒自动结算）
pnpm build                                   # 构建（gen-docs + `next build`，output: 'export'，产物为静态站点）
pnpm start                                   # 本地静态服务构建产物（`npx serve@latest out`，非 `next start`）
pnpm lint                                   # ESLint（next/core-web-vitals + react-hooks + jsx-a11y）
pnpm test                                    # Vitest（watch 模式）
pnpm test:run                                # Vitest 单次跑
pnpm test:coverage                           # 覆盖率报告（v8）
pnpm test:contract                           # 合约集成测试（需本机 anvil）
pnpm e2e                                     # Playwright 端到端（自动起 anvil + HTTP dev server:3100）
pnpm e2e:fast <spec>                         # 预热 dev server 后再复用跑（单 spec 冷跑提速，~25-40s）；参数透传给 playwright
pnpm e2e:ui                                  # Playwright 可视化排查
pnpm e2e:deploy                              # 手动重生成 E2E 链快照
pnpm e2e:kill                                # 安全清理残留 E2E 进程（按端口 8546/3100 + 精确路径杀，绝不误杀 next dev）
pnpm e2e:coverage                            # E2E 跑一遍并出代码覆盖率（V8→monocart，报告 e2e/coverage/）
pnpm coverage:unit                           # 单测覆盖率导出 monocart raw（供合并；不动 test:coverage 的门）
pnpm coverage:merge                          # 合并 单测⋃E2E 覆盖率 → coverage-reports/merged/
pnpm coverage:combined                       # 串跑 coverage:unit → e2e:coverage → coverage:merge
```

> 包管理器：仓库使用 **pnpm**（`pnpm-lock.yaml` / `pnpm-workspace.yaml`）。首次安装与依赖变更请用 `pnpm install`。

### 关于 TypeScript

**项目不做 TS 化。** `tsconfig.json` 保留只是为 Next.js 的 `paths` 别名服务，`strict: false` + `ignoreBuildErrors: true` 是有意保留的设定，不要当成"待还的债"。新写文件默认 `.js` / `.jsx`；不要建议 TS 迁移。运行时测试（`vitest`）就是 source of truth。

### 本地手动测试开奖（local-reveal）

本地链（chainId 31337）用 `MockEntropy` 桩替代真实 Pyth Entropy，**没有 provider/keeper 自动触发回调**——所以 `next dev` 里手动 draw（刮刮卡 `draw`/`buyAndDraw`、彩票 `requestDraw`）后 seq 永远停在 `requested`，不铸票、不结算。App 内的"手动 reveal"按钮走 Pyth fortuna，`PYTH_CHAIN_ID_MAP` 无 31337 条目 → 直接抛错；`retryRequest` 也只是再排一个没人回调的请求。**app 内没有任何办法推进本地开奖。**

用 [scripts/local-reveal.mjs](scripts/local-reveal.mjs)（`pnpm reveal:local`）替 keeper 调 `MockEntropy.mockReveal`，一次覆盖**刮刮卡 + 彩票两条流程**：

```bash
pnpm reveal:local                              # 一次性：扫掉当前所有 pending 开奖（两条流程）
pnpm reveal:local -- --watch                   # 守护：轮询自动 reveal（模拟 keeper，draw 后数秒自动结算）
node scripts/local-reveal.mjs --flow lottery --seq 3      # 只 reveal 指定流程的某个 seq
node scripts/local-reveal.mjs --flow scratchcard --fail 5 # markCallbackFailed → 该 seq 进 recoverable，可在 app 内点 re-draw 测恢复
# 其它：--interval <秒>（watch 间隔，默认 3）、--rpc <url>（默认 :8545）、--key <0x..>（默认 hardhat #0）
```

reveal 后前端 DrawProgress/PendingDrawList 5s 轮询翻到 `drawn` 并显示出票/奖金。要点：

- **两个 mock 的 `mockReveal` 首参语义不同**（已核对合约源码）：刮刮卡传 **ScratchCard 合约地址**（requester）；彩票传 **entropyProvider**（Core mock 内部转发给存储的 requester=GreatLotto）。脚本按流程自动分流。
- **发现 pending**：枚举两个 mock 的 `nextSequenceNumber` + `getRequestV2`（`requester != 0` 即仍 pending，reveal 后归零天然去重），无需扫事件日志；retry 产生的新 seq 下一轮自动被拾起。
- **地址来源**：刮刮卡 mock/合约 + provider 读 `src/app/launch/address.json[31337]`（app 自己的地址本）；彩票 mock 读 sibling `../GreatLottoCore/ignition/deployments/chain-31337/deployed_addresses.json`（运行时地址本不含 core mock）。缺哪条自动 warn 跳过。
- **⚠️ 超时**：HardhatNetwork EDR 冷启动 + qty=10 开奖回调 ~1.1M gas，首个 tx 会超过 viem 默认 10s HTTP 超时 → 脚本已把 transport / receipt 超时拉到 60s。别把这个数调回去。
- 与 e2e 的 `e2e/helpers/mockReveal.js` 不同源：那个依赖 `e2e/state` 地址 + :8546 anvil；本脚本读运行时地址本 + Core 部署产物，指向开发者的 :8545 dev 链，两者互不干扰。

## 测试体系（4 层）

| 层 | 位置 | 跑法 |
|---|---|---|
| 0 Lint | `.eslintrc.json` | `pnpm lint` |
| 1 单元（纯函数） | `src/app/**/__tests__/*.test.js` | `pnpm test:run` |
| 2 组件 / Hook | 同上，使用 `test/renderWithProviders.jsx`（wagmi mock connector） | `pnpm test:run` |
| 3 合约集成 | `test/contract/*.test.js` + `vitest.contract.config.js` | `pnpm test:contract` |
| 4 E2E（真浏览器） | `e2e/*.spec.js` + `playwright.config.js` | `pnpm e2e` |

要点：

- **第 1、2 层共用** `vitest.config.js`（jsdom 环境）和 `test/setup.js`（注入 `NEXT_PUBLIC_*` 测试常量，polyfill `matchMedia` / `IntersectionObserver`）。
- **第 2 层** 通过 `renderWithProviders(ui, { chainId, account })` 包装 `WagmiProvider + QueryClientProvider`，连接器用 `wagmi/connectors` 的 `mock`。多链相关测试传 `chainId` 即可，不要直接 import 真实的 `getDefaultConfig`。
- **第 3 层** 用 `test/contract/anvilFixture.js` 启停 anvil（默认端口 8546，避开生产 8545）。所有用例以 `describe.skipIf(!isAnvilAvailable())` 包裹，未装 foundry 时自动 skip。详见 [test/contract/README.md](test/contract/README.md)。
- **第 4 层（E2E）** Playwright 真浏览器，覆盖彩票 / 刮刮卡两条核心流程的 happy-path（连钱包 → 购买/创建 → Pyth 回调 → 看到中奖）。`globalSetup` 自动起本地 anvil 31337（三仓 ignition 部署 + GLC mintFor + approve，快照存 `e2e/state/`，合约指纹不匹配自动重部署），`webServer` 自动起 HTTP dev server（端口 **3100**，非 HTTPS——避开混合内容拦截）。注入式无头钱包（EIP-1193/6963，wagmi 自动重连），RPC 经 `exposeFunction` 转 Node 侧 viem，`MockEntropy.mockReveal` 触发开奖回调。首次需 `pnpm exec playwright install chromium`。运行前 `~/.foundry/bin` 需在 PATH 上（globalSetup 起 anvil 用；本机可 `export PATH="$HOME/.foundry/bin:$PATH"`）。方案见 [doc/e2e-core-flows-plan.md](doc/e2e-core-flows-plan.md)，命令见 [README](README.md)。
  - **断言的是渲染文本，不只是链上态**：只 readback `getCardOverview` 会漏掉纯显示 bug（如 whole-token 值被 wei 格式化器渲成尘埃）。回归 spec 需断言页面上出现的人类可读值（见 `e2e/18-scratch-display-values.spec.js`）。
  - **冷编译提速 / 清理**：`next dev` 首次访问 `/launch/*` 会按需编译整个 launch shell（wagmi/rainbowkit/walletconnect），冷跑单 spec 可能逼近单测超时。用 **`pnpm e2e:fast <spec>`**：先起 dev server + 预热重路由，再让 playwright 经 `reuseExistingServer` 复用（跑完自动清理、复用已在跑的 server 时不杀）。跑崩留了残留进程 → **`pnpm e2e:kill`**（按端口 + 精确路径 `@playwright/test/cli.js` 杀；⚠️ 切勿 `pkill -f playwright`——next dev 的 pnpm 路径含 `@playwright+test` 会被误杀）。config 里 `timeout` 已给到 180s 兜底冷编译。
- 常见陷阱：`launch/hooks/globalVars.js` 在 import 时即读取 `process.env.NEXT_PUBLIC_OWNER_ADDRESS`，所以这些环境变量必须在 `test/setup.js` 顶部、任何业务模块 import 之前赋值。

### 代码覆盖率（V8 + monocart，含 E2E 与合并）

两条独立的覆盖率轨，都锁定在 `src/app/**`：

- **单测门（不变）**：`pnpm test:coverage` 仍用 vitest 内置 v8 provider + `vitest.config.js` 里的 thresholds，作用域 = "逻辑层"（hooks/lib/contract hooks）。这是 CI 硬门，下面的覆盖率工具**不触碰**它。
- **E2E 覆盖率**：`pnpm e2e:coverage`（= `E2E_COVERAGE=1` + 加内存 + `--retries=1`）。真浏览器跑一遍，用 Chromium V8 coverage 经 `next dev` 的 sourcemap 映射回源码，由 `monocart-coverage-reports` 出报告（`e2e/coverage/index.html` + `lcov.info`）。不设该 env 时 `pnpm e2e` 全程 no-op。管线：`e2e/setup/coverage.js`（共享 filters/sourcePath）→ `e2e/fixtures/wallet.js` 的 `page` fixture 起停 V8 → `global-teardown` 合并出报告。
- **合并（单测 ⋃ E2E）**：`pnpm coverage:merge`（或 `coverage:combined` 串跑三步）。用 monocart 的 `raw` + `inputDir` 做真 V8 合并（非 lcov 文本拼），产物 `coverage-reports/merged/`。看"两条测试都没碰到的盲区"用这个。基线：E2E ≈ 77% 行 / 全套 25 spec 绿；合并 ≈ 91% 行。

非显然点（改这套前必看）：

- **`reportAnonymousScripts: true` 必开**：`next dev` 用 eval-source-map，每个模块是 eval 出的匿名脚本、map 内联；不开则只拿到外层 chunk、映射不回源码。
- **作用域按 entry URL 收敛**：app 模块的 entry url 形如 `webpack-internal:///(app-pages-browser)/./src/app/...`，`entryFilter` 只留含 `/src/app/` 且非 `/node_modules/` 的 entry（否则 2000+ node_modules 污染分母）。
- **`sourcePath` 统一 anchor 到 `src/app/`**：让单测的绝对路径与 E2E 的虚拟路径合并到同一 key，否则合并报告里同一文件会裂成两条。
- **`vitest-monocart-coverage` 必须 pin `3.0.2`**：`4.x` 依赖 vitest 3 的 `environments` API，在本仓 vitest 2.1.9 上会 `TypeError: reading 'environments'` 崩。它只被 `vitest.coverage-merge.config.js`（合并专用 config，读 `mcr.config.mjs`）使用。
- **内存**：`e2e:coverage` 带 `NODE_OPTIONS=--max-old-space-size=8192`——每张页面的 V8 list（含全部源码）巨大，`add()` 时不给堆 Playwright worker 会 SIGABRT 爆堆；加内存后 25 spec 稳定全绿且更快（无 GC 抖动）。

## 整体架构

这是 GreatLotto 协议（链上彩票 + 投资 + DAO）的 Next.js 14 App Router 前端，纯前端、纯静态导出（`output: 'export'`），通过钱包直连链上合约，无应用后端。

### 路由结构

- `src/app/page.js` — 营销落地页（共享 Header，hash anchor 导航，自包含的 hero / features / flow / tokenomics / channels / stats / CTA 7 屏）。
- `src/app/launch/` — Web3 应用主壳，所有功能页都挂在这里：
  - `lottery`（彩票：购票 / 开奖 / 我的票 / 投资仓位）、`scratchcard`（刮刮卡：发行 / 购买 / 我的卡与奖票 / 管理）、`mine`（我的资产）、`vault`（销售利润金库）、`channel`（销售渠道）、`management`（仅 Owner 可见，含 `admin-role` / `benefit-vault` / `channel` / `coin` / `entropy` / `lottery` / `minttestcoin` / `nft-svg` / `partner` / `scratchcard` 子页）。
- `src/app/launch/layout.js` 提供 wagmi / react-query / RainbowKit 三层 Provider；`src/app/launch/template.js` 提供顶部导航 + 底部导航 + 全局 toast + 交易栏，并根据 `useAccount()` 决定是否渲染受保护内容。
- 根 `src/app/layout.js` 注入全局 Context：`Locale`（next-intl）、`IsMobile/IsTablet/IsDesktop`、`BottomSpace`，并固定 `<html className="dark">`（单一深色主题，无切换）。

### 链上层（重点）

- **支持的链** 由 `src/app/launch/layout.js` 中 `getDefaultConfig({ chains: appChains })` 决定：默认 `appChains = [arbitrumSepolia, baseSepolia]`；设 `NEXT_PUBLIC_ENABLE_HARDHAT=true` 时扩为 `[hardhat, arbitrumSepolia, baseSepolia, arbitrum, base]`（hardhat 置首，断连时默认选中本地链）。`mainnet` 仅供 ENS 解析用（不进 chains 列表）。
- **合约地址** 全部集中在 `src/app/launch/address.json`，按 chainId（`8453` Base / `42161` Arbitrum / `84532` baseSepolia / `421614` arbitrumSepolia / `31337` hardhat）分桶，每桶含 `payToken`（仅 `USDC`）、`contracts`（`GreatLotto` / `PrizePool` / `GreatCoin` / `GreatNft` / `InvestmentPosition` / `SalesVault` / `SalesChannel` / `ScratchCard` / `ScratchCardNFT` / `ScratchCardPrizePool`）与 `entropy`（`entropyAddress` / `entropyProvider`）。
- **地址解析**：`src/app/launch/hooks/address.js` 的 `useAddress()` 以 `useChainId()` 为索引读取 `address.json`，导出 `chainName`、`addressPackage`、`payToken`、`contracts`、各合约地址、`entropyAddress`、`entropyProvider`、`getApproveSpender`、`getScratchCardApproveSpender`、`getTokenName`、`getTokenDecimals`、`CoinList` 等。**所有页面都应通过 `useAddress` 获取地址，禁止硬编码。**
- **ABI**：`src/app/abi/*.json` 与 `src/app/launch/hooks/contracts/*.js` 一一对应；后者包装合约的读/写为 React Hook，并通过 `useWrite`（`hooks/write.js`）统一处理 `simulateContract → writeContract → waitForTransactionReceipt` 流程、错误归一化（`errorHandle` 解析 viem 的 `BaseError` / `ContractFunctionRevertedError`）和事务条目持久化。
- **签名授权**：`hooks/permit.js` 处理 EIP-2612 permit；某些代币在某些链上不支持 permit（如 sepolia 的 DAI），需走标准 `approve`。
- **全局常量与工具**：`src/app/launch/hooks/globalVars.js` 包含游戏参数（`PerBlockTime`、`BlueMax/BlueCount`、`RedMax/RedCount`、`PricePerCount`）、Owner 校验（`isOwner` 比较 `NEXT_PUBLIC_OWNER_ADDRESS`）、金额格式化（`formatAmount/parseAmount`）、组合数 `C(n,m)`、错误归一化等。修改这些常量会影响多个页面，需同步链端配置。

### 跨切面（cross-cutting）

- **全局 Toast**：`launch/hooks/globalToast.js` + `globalToastContext.js`，由 `template.js` 提供 `SetGlobalToastContext`，错误处理路径默认推送 toast。Toast 组件本身基于 Tailwind + lucide 图标自定义，按 status 自动隐藏（success/info 5s、error 15s、pending 不自动消失）。
- **交易追踪**：`launch/hooks/transactions.js` 维护 pending 交易列表并轮询回执；`useWrite` 写入，`TransactionBar` 展示。
- **i18n**：`hooks/i18nLocale.js` 维护 `locale` state（持久化到 `localStorage['global-locale']`），按需 `import('/messages/${locale}.json')`，与 `next-intl` 的 `NextIntlClientProvider` 配合。支持 7 种语言：`en/fr/es/pt/ja/zh-CN/zh-HK`，新增语言需同时更新 `locales` 表、`/messages/*.json` 与 `rainbowKitLocale` 映射。
- **媒体查询**：`hooks/mediaQuery.js` 用 `window.matchMedia` 实现 `isMobile/isTablet/isDesktop`，断点对齐 Tailwind（`md=768`、`sm=640`、`lg=1024`）。优先用 Tailwind 响应式 class（`md:`、`lg:`）；只有真正需要 JS 分支（不同 hook、不同布局组件）时才用 Context。
- **路径别名**：`@/*` → `./src/app/*`（见 `tsconfig.json`）。注意：app 内的引用是 `@/launch/...`、`@/hooks/...`、`@/components/...`、`@/abi/...`，**不是** `@/src/app/...`。

### UI 体系

- **样式栈**：Tailwind CSS **v4**（CSS-first，无 `tailwind.config.ts`；PostCSS 插件 `@tailwindcss/postcss`，prefixing 内置无 autoprefixer）+ shadcn 风格自定义 primitives + Radix UI（Popover / Dialog / Tooltip）+ lucide-react 图标 + framer-motion + Geist / GeistMono 字体（`geist` 包，经 `next/font/local` 注入）。动画工具类由 `tw-animate-css`（v4 原生，替代旧 `tailwindcss-animate`）经 `globals.css` 的 `@import` 提供。**浏览器基线**：Safari 16.4+ / Chrome 111+ / Firefox 128+（`color-mix` 等）。
- **设计 token**：所有颜色 / 圆角 / 阴影 / 球号渐变定义在 [src/app/styles/tokens.css](src/app/styles/tokens.css)（保持 hex/rgba 原值不变，被 150+ 处原始 `var()` + RainbowKit 的 `greatLottoTheme`（`[data-rk]` 作用域内经 `var()` 继承）直接消费）；[globals.css](src/app/globals.css) 的 `@theme` 块加一层 `--color-*` / `--radius-*` / `--shadow-*` / `--font-*` **桥接别名**指向这些 token，供 Tailwind v4 生成工具类（`bg-bg-base`、`text-fg`、`border-border-subtle`、`shadow-glowCyan` 等）。球号渐变 `bg-ball-red` / `bg-ball-blue` 由 `@utility` 块提供（v4 无 `--background-image-*` 命名空间）。
- **共享 primitives**：
  - [components/ui/button.tsx](src/app/components/ui/button.tsx) — `Button`（variants: primary/secondary/ghost/danger，sizes: sm/md/lg/icon；统一 uppercase + tracking）
  - [components/ui/popover.tsx](src/app/components/ui/popover.tsx) / [sheet.tsx](src/app/components/ui/sheet.tsx) / [dialog.tsx](src/app/components/ui/dialog.tsx) / [tooltip.tsx](src/app/components/ui/tooltip.tsx) — Radix-based 弹层
  - [components/ui/responsiveModal.tsx](src/app/components/ui/responsiveModal.tsx) — 桌面 Dialog / 移动 Sheet 自动切换
  - [components/ui/select.tsx](src/app/components/ui/select.tsx) — 通用 Select（**禁止使用原生 `<select>`**）
- **业务原子**：
  - [launch/components/card.js](src/app/launch/components/card.js) — 玻璃拟态卡片（标题 + 可选 reload icon）
  - [launch/components/metric.js](src/app/launch/components/metric.js) — `Metric` / `MetricList` 标签-数值列表
  - [launch/components/coinPicker.jsx](src/app/launch/components/coinPicker.jsx) — 带 icon + 余额副标的代币选择器（基于 Select 模式）
  - [launch/components/balls.jsx](src/app/launch/components/balls.jsx) — 红 / 蓝 / 紫（brave）球号渲染
  - [launch/components/coinShow.jsx](src/app/launch/components/coinShow.jsx) — `glc()` / `eth()` / `usd()` 等格式化 helper
  - [launch/components/writeBtn.jsx](src/app/launch/components/writeBtn.jsx) — 写交易按钮（基于 `Button`，3s 冷却 + Loader2 spinner）
- **重要约定**：
  - 颜色用 `bg-bg-base` / `text-fg-secondary` / `border-border-subtle` 等 token-class。**`/X` 透明度修饰在 v4 下已生效**（经 `@theme` 桥接，Tailwind 生成 `color-mix(... N%, transparent)` + 不透明 fallback），可直接写 `bg-accent-cyan/15`、`text-warning/80` 等。⚠️ 历史遗留：v3 时期 token-class 的 `/X` **静默不生成**（bare `var()` 缺 `<alpha-value>`），全仓约 100 处 `/X` 曾是死类名，已随 v4 升级（`upgrade-tailwind-v4` change）全部恢复——旧代码里那些 `/X` 现在才真正起作用，改 token 透明度时按预期渲染即可。
  - 统一类名合并用 [lib/cn](src/app/lib/cn.ts) 的 `cn()`（`clsx` + `tailwind-merge`）。
  - 移动端触屏目标已通过 [globals.css](src/app/globals.css) 的 `@media (pointer: coarse) { button { min-height: 44px } }` 全局保底，组件内不必单独加。

### 服务工作线程（PWA）

- `next.config.js` 中通过 `@serwist/next` 在 dev / build 阶段注入 SW：`swSrc: "src/app/sw.js"`，输出到 `public/sw.js`（`tsconfig` 已 `exclude` 该输出文件）。
- `src/app/layout.js` 含 PWA manifest / apple-touch-icon / theme-color 等 meta，已按移动 App 体验配置。

## 重要约定

- **静态导出限制**：`output: 'export'` + `images: { unoptimized: true }` + `trailingSlash: true`。不要使用任何依赖 Node.js 运行时的 Next 特性（API Routes、Server Actions、动态 SSR 等）。所有动态行为必须发生在客户端（`'use client'`）或链上。
- **Owner 路由**：`management` 页面通过 `template.js` 中 `isOwner(accountAddress)` 动态加入导航；该比较基于 `NEXT_PUBLIC_OWNER_ADDRESS`，仅是 UI 守卫，真正权限由合约校验。
- **环境变量**（`.env.local` / `.env.production`）：`NEXT_PUBLIC_ALCHEMY_API_KEY`、`NEXT_PUBLIC_ENABLE_HARDHAT`、`NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`、`NEXT_PUBLIC_OWNER_ADDRESS`。RPC URL 在 `launch/layout.js` 中以 Alchemy 为默认覆写。
- **金额单位**：链端余额一律用 `bigint`；展示用 `formatAmount(amount, decimals)`，输入解析用 `parseAmount(str, decimals)`，decimals 按代币从 `CoinList` 取（`CoinList` 现仅 `GLC`=18、`USDC`=6）。
