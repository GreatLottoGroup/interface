# M1 执行记录

> 完成日期：2026-05-21
> 关联计划：[plan file](~/.claude/plans/glowing-giggling-sunrise.md)
> 整体方案：[scratchcard-integration-plan.md](./scratchcard-integration-plan.md)

## 完成项

### 1. 链清单切换
- [src/app/launch/layout.js](../src/app/launch/layout.js)：从 `mainnet/sepolia/holesky/hardhat` 切换为 `arbitrum / arbitrumSepolia / base / baseSepolia + 条件 hardhat`。Hardhat 由 `NEXT_PUBLIC_ENABLE_HARDHAT=true` 控制，仅本地启用，避免上线产物里出现 31337。
- [src/app/launch/hooks/globalVars.js](../src/app/launch/hooks/globalVars.js)：`chains` 映射改为 5 链（42161/421614/8453/84532/31337）；新增 ScratchCard 常量（`MaxAwardLevels=32 / MaxDrawQuantity=10 / ScratchCardPayCoins=['USDT','USDC'] / EntropyFeeBufferRate=1.2 / CardArtAspectRatio='5:3'`）；新增 `blockExplorers / getTxUrl / getAddressUrl / getNftMarketplaceUrl` 帮助函数。
- [test/renderWithProviders.jsx](../test/renderWithProviders.jsx)：`CHAIN_MAP` 同步切换。
- 已用方 `transactionBar.js` / `tickets.js` 的 etherscan/opensea URL 内联硬编码替换为统一帮助函数。
- `payCoin.js`：`usdtIncreaseAllowance` 的"非 sepolia 时强制 usdtABI"逻辑改为"仅 hardhat 强制"，因 Arbitrum / Base 上的 USDT 是标准 ERC20。

### 2. address.json schema 重写
- [src/app/launch/address.json](../src/app/launch/address.json)：旧的 `1 / 11155111 / 17000` 桶删除；新增 `42161 / 421614 / 8453 / 84532` 桶（地址全部留空字符串，等部署后回填）；`31337` 桶保留旧 hardhat 测试地址 + 新增 `ScratchCardContractAddress / ScratchCardNFTContractAddress` 占位；每桶新增 `entropy: { entropyAddress, entropyProvider }` 段。
- [src/app/launch/hooks/address.js](../src/app/launch/hooks/address.js)：`addressPackage` 缺失时返回 `EMPTY_PACKAGE` 不抛错；新增 `safeIsAddressEqual` 处理空字符串地址；新增导出 `entropyAddress / entropyProvider`；移除 sepolia DAI permit 特例。
- 测试 [address.test.jsx](../src/app/launch/hooks/__tests__/address.test.jsx)：原 sepolia 用例删除，新增 arbitrumSepolia chainName 用例。

### 3. 路由重组（git mv 保留历史）
- 5 个彩票页迁移：`/launch/{issue,explore,mine,draw,investment}/*` → `/launch/lottery/{issue,explore,mine,draw,investment}/*`。
- 跨页 import 修复：
  - `lottery/investment/components/deposit.js` → `@/launch/lottery/issue/components/payCoin`
  - `lottery/mine/page.js` → `@/launch/dao/components/myDao` / `@/launch/lottery/investment/components/myInvestment` / `@/launch/channel/components/myChannel`
  - `management/page.js` → `@/launch/lottery/explore/components/greatCoin` / `@/launch/channel/components/channelList`
- 新增 [src/app/launch/lottery/layout.js](../src/app/launch/lottery/layout.js)：副导航（5 项）。

### 4. 旧 URL 客户端 redirect
- 5 个 stub：[issue](../src/app/launch/issue/page.js) / [explore](../src/app/launch/explore/page.js) / [mine](../src/app/launch/mine/page.js) / [draw](../src/app/launch/draw/page.js) / [investment](../src/app/launch/investment/page.js)。每个 ~10 行，`useRouter().replace('/launch/lottery/<slug>/')`。Build 产物显示每个路径仅 ~360B，开销极小。

### 5. 刮刮卡占位骨架
- [src/app/launch/scratchcard/layout.js](../src/app/launch/scratchcard/layout.js)：副导航（Explore / Issue / Manage / Mine）。
- 4 个占位页：[explore](../src/app/launch/scratchcard/explore/page.js) / [issue](../src/app/launch/scratchcard/issue/page.js) / [manage](../src/app/launch/scratchcard/manage/page.js) / [mine](../src/app/launch/scratchcard/mine/page.js)。
- 占位文案标注 "Coming in M2 / M3"。

### 6. 主导航改造
- [src/app/launch/template.js](../src/app/launch/template.js)：`_navList` 拆为 `productNav`（Lottery / ScratchCard）+ `sharedNav`（Balance / DAO / Channel），合并扁平化传给 `Header`。`name` 字段对应 `/launch/<segment>` 一级路由段，`useSelectedLayoutSegment()` 自动高亮。
- [src/app/launch/components/bottomNav.js](../src/app/launch/components/bottomNav.js)：移动端底部 5 项快捷入口同步切换。

### 7. /launch/balance 聚合页雏形
- [src/app/launch/balance/page.js](../src/app/launch/balance/page.js)：双卡片布局——
  - 左：钱包余额（仅展示当前链 `address.json` 配置了真实地址的代币）
  - 右：DAO benefit pool 余额（GLC / GLETH 双轨）+ 跳转入口（DAO / Channel / Lottery Mine / ScratchCard Mine）
- 不实现 claim 按钮——按 §11 决议，per-product 待领奖在各产品 Mine 页处理。

### 8. 验证
- `pnpm test:run`：**47 / 47 通过** ✓
- `pnpm next build`：**通过** ✓（所有路由静态生成 OK，含 5 条新 lottery / 4 条新 scratchcard / 1 条 balance / 5 条旧 URL redirect）
- `pnpm lint`：**未通过 — 但是 pre-existing 配置问题**（`react-hooks` 插件在 `.eslintrc.json` 与 `next/core-web-vitals` 中重复声明），与 M1 改动无关。建议后续从 `.eslintrc.json` 的 `plugins` 字段移除 `react-hooks`。

## 未完成（M1 范围之外）

- 合约改动 §7.1.1 / §7.1.2 / §7.1.3 / §7.1.4 / §7.2 —— M2 范围。
- 真实合约地址回填到 `address.json` 4 个新链桶 + 31337 的 ScratchCard 占位 —— 需先部署。
- ABI 复制 `ScratchCard.json / ScratchCardNFT.json` 到 `src/app/abi/` —— M2 范围。
- 刮刮卡真实业务 hooks（`hooks/contracts/ScratchCard.js / ScratchCardNFT.js`）—— M2 范围。
- 刮刮卡 Issue / Explore / Mine / Manage 完整页面 —— M2 / M3 范围。
- 卡面 SVG 渲染 / 刮开动效 / i18n 翻译收口 / 落地页双产品介绍 —— M3 / M4 范围。

## 给用户的接力清单

### 必须的本地配置

`.env.local` 新增：

```env
NEXT_PUBLIC_ENABLE_HARDHAT=true
# 已有的不变
# NEXT_PUBLIC_ALCHEMY_API_KEY=
# NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=
# NEXT_PUBLIC_OWNER_ADDRESS=
# NEXT_PUBLIC_BENEFIT_ADDRESS=
```

不设此变量时，钱包连接器只列出 4 条线上链；本地开发跑 hardhat node 时无法选中本地链。

### 部署后需要回填

`src/app/launch/address.json` 的 4 个新链桶（`42161 / 421614 / 8453 / 84532`）所有 `payToken` / `contracts` / `entropy` 字段当前为空字符串，部署后由人填入真实地址。Pyth Entropy 地址必须当日从 [docs.pyth.network/entropy/contract-addresses](https://docs.pyth.network/entropy/contract-addresses) 取最新值。

### 浏览器手动走查清单

启动 `pnpm next dev --experimental-https` 后逐一访问：

- [ ] `/launch/lottery/issue` 渲染正常
- [ ] `/launch/lottery/explore` 渲染正常
- [ ] `/launch/lottery/mine` 渲染正常（含 dao/investment/channel cross-import）
- [ ] `/launch/lottery/draw` 渲染正常
- [ ] `/launch/lottery/investment` 渲染正常
- [ ] `/launch/scratchcard/explore` 显示占位
- [ ] `/launch/scratchcard/issue` 显示占位
- [ ] `/launch/scratchcard/manage` 显示占位
- [ ] `/launch/scratchcard/mine` 显示占位
- [ ] `/launch/balance` 显示余额 + DAO 池
- [ ] `/launch/dao` 不变
- [ ] `/launch/channel` 不变
- [ ] `/launch/management` 渲染正常（owner 账号下出现在主导航）
- [ ] 旧 URL `/launch/issue` 自动跳到 `/launch/lottery/issue`（其它 4 个旧路径同理）
- [ ] 主导航 5 项均可点击
- [ ] lottery 副导航 5 项切换流畅
- [ ] scratchcard 副导航 4 项切换流畅
- [ ] 钱包链选择器列出 Arbitrum / Arbitrum Sepolia / Base / Base Sepolia + Hardhat（设了 ENABLE_HARDHAT 时）

### M2 启动指引

新会话里启动 M2 时，重新加载：

- [interface/doc/scratchcard-integration-plan.md](./scratchcard-integration-plan.md)（整体方案，包含 §7.1 合约改动）
- [interface/doc/m1-execution-notes.md](./m1-execution-notes.md)（本文件）
- ScratchCard 仓库的 `CLAUDE.md` 与 `doc/draw-logic-design.md`

M2 第一步是 ScratchCard 合约改动（§7.1 + §7.2），含 OpenSpec 流程；改完部署后再做前端 hooks / 页面。
