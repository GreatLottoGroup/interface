# Design: UI 导航重构 + 管理界面拆分

## Context

纯前端重构（不动合约）。导航骨架由硬编码数组驱动（`template.js` 顶栏 + 各域 `layout.js` 子导航），管理界面用 Next.js App Router 的 `layout.js`（子导航）+ `template.js`（owner 守卫）组合。所有改动须保持 `pnpm build` 静态导出通过、`pnpm test:run` 不回归。

## Key Decisions

### 语言切换：`key={locale}` 重挂
next-intl v3 的 `NextIntlClientProvider` 在 `messages` prop 引用变化时不刷新 `useTranslations` consumer（intl context 只建一次）。最小修复是给 Provider 加 `key={locale}` 强制按 locale 重挂子树；同时覆盖「module 缓存返回同引用 messages」的次因（因为 `switchLocale` 总会先 `setLocale`，locale 必变）。不改 hook 的 m6/m10/M7 逻辑。

### 管理界面：layout + template 组合
App Router 中 `template.js`（owner 守卫 `isOwner`）与 `layout.js`（子导航 tab 条）自动应用于全部嵌套子路由，故 8 个子路由无需各自重复守卫。索引 `management/page.js` 直接渲染 benefit-vault 内容（静态导出 `output: 'export'` 下不用 server `redirect()`，避免不可靠行为）。

### 管理视图取数（读现成合约接口，不动合约）
- **channelAdmin**：`getChannelCount` + `getChannelsPaged` 分页 + 每行 `accruedOf(chnId)` / `withdrawnOf(chnId)`。**入参是渠道 id（uint256），非地址**（按 ABI 核实）。
- **lotteryAdmin**：InvestmentPosition 仅 owner 维度枚举（`getPositionsByOwner(owner, offset, ≤20)`），**无全局枚举接口** → 设计为「按 owner 地址查询」。
- **scratchcardAdmin**：`balanceOfCardsByCreator` + `tokenOfCreatorByIndex` 枚举 → `getCardOverviewBatch` 分批 **≤ 20**（合约 `MAX_OVERVIEW_BATCH`，超限 revert `ErrorBatchTooLarge`）→ 前端筛 paused/stopped。
- 三视图均用 `chunkedAll` 有界并发 + try/catch 错误态（RPC 失败展示警告条而非静默空表）。

### 字段语义取舍（受链上结构限制，记录备查）
- **投资仓位「Shares」列实为 `principal`**：Position 结构无 `shares` 字段（字段为 principal/poolRemaining/accruedBenefit/paidBenefit/benefitCap/createdAt/alive），取 principal（本金）作为最接近语义。
- **刮刮卡 price 为整数枚、无 per-card payToken**：Card 单一币种 GLC（买家在购买时另选支付币，与发行期解耦），`price` 存整数枚，显示时按 GLC decimals 放大。发行 Issue 的 paytoken 选择与购买期 paytoken 互相独立（合约设计如此）。

### 共享组件提升
- `greatCoin.js`：`lottery/explore/components/` → `launch/components/`（Explore 目录删除前先迁，避免 management 引用断裂）。
- `myCoinBase.js`：`lottery/mine/components/` → `launch/components/`（顶级 Mine 复用，彩票 Mine 已去引用）。

## Risks / Trade-offs

- **lottery 管理视图无全局列表**：受合约接口限制，只能按 owner 查询。若未来要全局列表需合约加枚举接口（超出本次纯前端范围）。
- **i18n 非 EN locale 未补 Management.\* 全量**：靠 deepMerge 回退英文；管理为 owner-only，非 EN 下管理文案显示英文，属可接受完整性缺口。
- **孤立 `CardArtwork.jsx`**：删 Card Design 步后无引用，本次保留（删除组件留待确认），不影响运行。

## Verification

- `pnpm build` 静态导出通过（8 管理子路由 + mycard/myticket 等路由齐全，无 explore/mine 残留）。
- `pnpm test:run` 208/208 通过（含语言 hook 测试；`isOwner` 测试随 test/setup owner 地址同步更新）。
- dead-reference grep：无 `lottery/explore` / `scratchcard/mine` / `Shared pools` / `stableCoinList`（issue 页）残留。
