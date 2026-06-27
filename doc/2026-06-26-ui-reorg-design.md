# UI 功能调整 / 导航重构设计方案

> 日期：2026-06-26 · 仓库：`interface/`（Next.js App Router，纯静态导出，纯 JS，wagmi 2 + viem 2）
> 范围：**纯 interface 前端重构，不改任何合约**。如遇某项取数合约无现成接口，先反馈再决定。
> 落地路径约定：本方案 md 放 `interface/doc/`；后续实现计划走 writing-plans。

## 目标概述

一次性的前端导航与页面重组，覆盖：语言切换 bug 修复、彩票/刮刮卡页面精简、Mine 统一钱包+兑换、Channel/Vault 精简、管理界面拆分为 8 个 URL 子路由。

## 决策记录（来自 brainstorming 澄清）

| # | 决策 | 选择 |
|---|---|---|
| D1 | 管理子 tab 实现方式 | **URL 子路由**（可深链接、代码分割） |
| D2 | 移入管理的列表（渠道/暂停停止卡/仓位） | **新建管理专用视图**（非复用+flag） |
| D3 | 语言 bug 表现 | "点了没反应"（无可见变化）→ 先复现定位再修 |
| D4 | 总奖池/头奖取数 | **参考 investment 页已有**的 Contract Pool + Total Pool Remaining |
| D5 | GLC 兑换逻辑落点 | **只在顶级 Mine** 实现（不散落彩票/刮刮卡 Mine）|
| D6 | 整体范围 | **纯 interface 前端**，不动合约 |
| D7 | 彩票 Mine 处理 | 去掉 My Coins / My Channel 两 tab，只剩 ticket |
| D8 | 彩票 Explore 去除后 Pool 信息 | 进 Issue 页 |
| D9 | 刮刮卡 Mine 拆分 | 拆为两个**子导航项**（My Card / My Ticket）|
| D10 | 主菜单顺序 | Lottery / ScratchCard / Mine / Channel / Vault / Management |
| D11 | 刮刮卡 Issue 步骤 | **4 步，paytoken 进确认步** |
| D12 | 管理 tab 顺序 | 按列出顺序，默认落第一个 |
| D13 | 刮刮卡 paytoken | **参考彩票 paytoken 实现**（CoinPicker + 含 GLC 的币种列表）|

---

## 第 1 段：导航结构

### 主菜单（`launch/template.js`）
调整顺序，Vault 移到 Channel 后：
```
Lottery · ScratchCard · Mine · Channel · Vault · Management(owner-only)
```

### 彩票子导航（`lottery/layout.js`）—— 去掉 Explore
```
改前: Issue · Explore · Mine · Investment
改后: Issue · Mine · Investment
```

### 刮刮卡子导航（`scratchcard/layout.js`）—— Mine 拆两个子导航项，放 Explore 后
```
改前: Explore · Issue · Manage · Mine
改后: Explore · My Card · My Ticket · Issue · Manage
```

### 管理（`launch/management/`）—— 单一长页改为 8 个 URL 子路由（owner-only）
```
/launch/management/benefit-vault   Benefit&Vault   (默认)
/launch/management/nft-svg         NFT SVG
/launch/management/entropy         Entropy
/launch/management/coin            GreatLottoCoin
/launch/management/channel         Channel（渠道列表 + 分润/提取明细）
/launch/management/lottery         Lottery（所有仓位列表）
/launch/management/scratchcard     ScratchCard（暂停/停止卡 + 发行情况）
/launch/management/partner         PARTNER Role
```

### 底部移动导航（`bottomNav.js`）
维持 Lottery / ScratchCard / Mine 三项不变。

---

## 第 2 段：彩票 + 刮刮卡 页面内部改动

### 彩票（Lottery）

**A. Issue 页加奖池信息**（`lottery/issue/page.js`）
- 顶部加奖池概览卡，**复用 investment 页取数方式**（`usePrizePool` 的 `getContractPool` + `getTotalPoolRemaining`）
  - 总奖池 = `contractPool + totalPoolRemaining`
  - 头奖池 = 总奖池 × 40%（前端计算，纯展示）
- 原 Explore 的 PrizePool（Normal/Rolling/Debt）与 GreatCoin 组件随 Explore 删除而移除（Issue 页只要总奖池/头奖池）
- 实现前核对：彩票 PrizePool = GreatLottoCore 的 PrizePool，沿用 investment 页同一 hook

**B. Mine 页**（`lottery/mine/page.js`）
- 标题改 "My Ticket"
- 删除 `My Coins` / `My Channel` 两 tab（连同 `myCoinBase.js`、`MyChannelCoin` 在此页引用）
- 去 tab 结构，直接渲染 ticket 列表（原 `tickets.js`）

**C. Investment 新建仓位**（`lottery/investment/components/deposit.js`）
- 去掉 `Contract Pool` / `Total Pool Remaining` 两个 Metric 展示
- 取数 hook 保留（供 Issue 页 A 复用），仅 deposit 卡片不渲染这两行

### 刮刮卡（ScratchCard）

**D. Explore 页**（`scratchcard/explore/page.js`）
- 只显示 Active 卡
- 去掉 paused/stopped 状态筛选按钮
- 去掉 coins 币种筛选下拉
- 暂停/停止卡列表挪到 `/management/scratchcard`

**E. Issue 页改 4 步**（`scratchcard/issue/page.js`）
```
Step1 基本信息（去 paytoken：name / price / quantity / description / color）
Step2 奖档（AwardEditor）
Step3 概率 & 利润预览
Step4 确认 & 发行（含 paytoken 选择 + 发行按钮）
```
- 删除原 Step4 Card Design（CardArtwork 预览）
- paytoken 从 Step1 移到 Step4
- **paytoken 参考彩票实现**：用彩票同款 `CoinPicker` + 含 GLC 的币种列表（取 `Object.keys(CoinList)`），替换原 `stableCoinList`

**F. 输入框/select 背景统一**（刮刮卡各表单）
- 当前刮刮卡：`bg-bg-overlay/50`（半透明）+ `font-mono`
- 彩票口径：`bg-bg-overlay`（不透明）
- 改刮刮卡所有 input/select 对齐彩票 → 去 `/50` 透明修饰

**G. Mine 拆两页**（新建 `scratchcard/mycard/` + `scratchcard/myticket/`，删 `scratchcard/mine/`）
- My Card 页：原 cards tab 内容；In-flight draws / Pending payouts 状态**融入对应卡片**，不单列
- My Ticket 页：原 tickets tab 内容；相关 payout 状态**融入票面**，不单列
- i18n：补 `ScratchCard.mine.tabInflight` / `ScratchCard.mine.tabPayouts`（7 个 locale）。拆页后这两 key 语义弱化；实现时定为「补翻译以最小改动」或「改 key 名」，倾向补翻译

---

## 第 3 段：Mine（顶级）/ Channel / Vault

### Mine（顶级，`launch/mine/page.js`）
- **Wallet 区**：展示 GLC 余额 + 兑换 USDC 功能；**复用 `lottery/mine/components/myCoinBase.js` 兑换逻辑**，提升到顶级 Mine 使用（彩票 Mine 已删该 tab，不再引用）。保留其余 token 余额展示，GLC 突出 + 兑换入口
- **去掉** `Shared pools (informational)` 区

### Channel（`launch/channel/page.js`）
- MyChannel 保留（个人渠道 ID/名称/pending/accrued/withdrawn + 提取 + 注册改名）
- **去掉** ChannelList 的 `Total Withdrawn` / `Global Pending` 全局指标
- **去掉** 整个 Channel List 列表 → 挪到 `/management/channel`
- 结果：Channel 页只剩 MyChannel

### Vault（`launch/vault/page.js`）
- 仅主菜单顺序调整（移 Channel 后，见第 1 段），**页面内部不变**（Overview + Deposit + Redeem）

---

## 第 4 段：管理界面 8 子路由 + 语言修复

### 管理重构（`launch/management/`）
- `management/layout.js`：保留 `ManagementTemplate`（owner 守卫）+ 加 8 项子导航 tab 条，默认重定向 `benefit-vault`
- 每子路由一个 `page.js`，尽量复用现有 `management/components/*`

| 路由 | 内容 | 复用/新建 |
|---|---|---|
| `benefit-vault` | Sell Benefit Rate + Sales Vault Top-Up | 复用 `benefitRateM.js` + `vaultM.js` |
| `nft-svg` | NFT SVG 渲染器地址 | 复用 `nftSvgM.js` |
| `entropy` | Entropy 配置（SC + Lottery） | 复用 `entropyM.js` |
| `coin` | GLC Recover + Mint Test + Burn Test | 复用 `coinM.js` + 整合 `minttestcoin`；Burn 若无组件则新增对称 burn 调用 |
| `channel` | 渠道列表 + 每渠道分润/提取明细 | **新建** |
| `lottery` | 所有仓位列表 | **新建** |
| `scratchcard` | 暂停/停止卡列表 + 发行情况 | **新建** |
| `partner` | PARTNER_CONTRACT_ROLE 管理 | 复用 `partnerRoleM.js` |

**新建 3 视图取数（读现成合约接口；缺 hook 则补前端 hook，不动合约）**：
- `channel`：`SalesChannel` 的 `accruedOf` / withdrawn / 渠道枚举（含原全局 Total Accrued/Withdrawn/Pending + 每行明细）
- `lottery`：投资仓位枚举（InvestmentPosition Enumerable）
- `scratchcard`：`getCardOverviewBatch` + 按 creator 枚举（`balanceOfCardsByCreator` / `tokenOfCreatorByIndex`），筛 paused/stopped + 发行明细
- ⚠️ 若某枚举接口前端未接 / 合约无 burn 接口，实现时先反馈

### 语言切换 bug（第零条，"点了没反应"）

**现状**：`i18nLocale.js` / `setting.js` / `layout.js` 逻辑表面正确：`switchLocale` → `setLocale`+`setMessages` → `RootLayout` 重渲染 → `NextIntlClientProvider` 拿新 `messages`。已含 m6/m10/M7 修复。

**方法**：用 systematic-debugging，**先复现定位再修**（`pnpm dev` → 点切换 → 观察 console + DOM → 锁定根因 → 最小修改 → 验证多语言 + 刷新持久化）。

候选根因（按可能性）：
1. next-intl v3 `NextIntlClientProvider` 不随 `messages` prop 变化重渲染子树 → 常见修法 `key={locale}` 强制重挂（**最可能**）
2. `Setting` 拿到的 `switchLocale` 为 stale/`null`（context 链路）
3. `messages` 引用未变（`deepMergeMessages` 缓存命中传同一引用）

以复现结果为准，避免盲改。

---

## 受影响文件清单（预估）

- 导航：`launch/template.js`、`launch/components/bottomNav.js`（确认不变）、`lottery/layout.js`、`scratchcard/layout.js`、`management/layout.js`
- 彩票：`lottery/issue/page.js`、`lottery/mine/page.js`(+`components/tickets.js`)、`lottery/investment/components/deposit.js`；删 `lottery/explore/`
- 刮刮卡：`scratchcard/explore/page.js`、`scratchcard/issue/page.js`、新建 `scratchcard/mycard/`+`scratchcard/myticket/`、删 `scratchcard/mine/`；刮刮卡表单输入样式
- Mine/Channel：`launch/mine/page.js`、提升 `myCoinBase.js`、`launch/channel/page.js`(+`components/channelList.js` 调整/移用)
- 管理：`management/` 下 8 个子路由 page + layout；整合 `minttestcoin`；新建 channel/lottery/scratchcard 管理视图 + 必要 hook
- i18n：7 个 locale json 补 key + 新增管理子导航/页面文案
- 语言修复：`layout.js`（或 `i18nLocale.js`）

## 测试 / 验收

- `pnpm build` 通过（静态导出）
- `pnpm test:run` 现有用例不回归；语言 hook 测试保持绿
- 语言切换：点击即时生效 + 刷新持久化 + 7 语言可切
- owner 路由守卫不破；8 子路由可深链接
- 各页改动手动走查（dev server）

## 非目标（YAGNI）

- 不改任何合约、不加合约接口
- 不做 i18n 全量补译（只补本次新增/缺失 key）
- Vault 页内部不动
- 不做无关重构
