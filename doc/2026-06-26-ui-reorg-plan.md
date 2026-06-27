# UI 功能调整 / 导航重构 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 重组 interface 前端导航与多个页面（语言修复、彩票/刮刮卡精简、Mine 统一钱包兑换、Channel/Vault 精简、管理界面拆 8 个 URL 子路由），纯前端不动合约。

**Architecture:** Next.js App Router 静态导出。导航 = 顶栏 `template.js` + 子导航 `layout.js` 的硬编码数组编辑。管理区从单一长页拆为 8 个子路由 `page.js`，复用现有 `management/components/*` 卡片，`management/template.js` 的 owner 守卫自动覆盖嵌套路由。刮刮卡 Mine 4-tab 拆成两个独立子路由页。语言修复走 systematic-debugging（先复现）。

**Tech Stack:** Next.js 14 App Router（`output: 'export'`）、纯 JS/JSX、wagmi 2 + viem 2、next-intl v3、Vitest + RTL、Tailwind token 类。

**设计文档:** [2026-06-26-ui-reorg-design.md](./2026-06-26-ui-reorg-design.md)

**通用约定（实现前必读）:**
- 纯 JS，新文件用 `.js`/`.jsx`。路径别名 `@/*` → `./src/app/*`。
- 金额一律 `bigint`，显示 `formatAmount(amt, decimals)`，GLC=18 / USDC=6。
- toast 形状 `{status, subTitle, message}`；`useWrite` 失败返回 `[undefined]`，成功 toast/刷新须 `if(tx)` 守门。
- 不逐步 commit 到远端；每个 Task 末尾的 `git commit` 是本地提交，便于回滚/review（符合用户「只在要求时推送」偏好——这里只本地 commit 不 push）。
- 验证命令：`pnpm lint`、`pnpm test:run`、`pnpm build`。改动 i18n 后 7 个 locale 都要同步（缺失 key 自动回退英文，但本次新增 key 至少补 en + zh-CN，其余 locale 补英文占位以免回退突兀——见 Task 0 说明）。

---

## File Structure

**导航（数组编辑）**
- `src/app/launch/template.js` — 顶栏顺序：Vault 移到 Channel 后
- `src/app/launch/lottery/layout.js` — 去 Explore
- `src/app/launch/scratchcard/layout.js` — Mine 拆成 My Card / My Ticket，放 Explore 后

**彩票**
- `src/app/launch/lottery/issue/page.js` — 顶部加奖池概览（复用 usePrizePool）
- `src/app/launch/lottery/mine/page.js` — 标题 My Ticket，去 coins/channel tab，只留 tickets
- `src/app/launch/lottery/investment/components/deposit.js` — 去 Contract Pool / Total Pool Remaining 展示
- 删除 `src/app/launch/lottery/explore/`（整目录）

**刮刮卡**
- `src/app/launch/scratchcard/explore/page.js` — 只显示 Active，去状态筛选 + coin 筛选
- `src/app/launch/scratchcard/issue/page.js` — 4 步，paytoken 进 Step4，删 Step4 Card Design，输入样式对齐彩票，币种参考彩票（全 CoinList 含 GLC）
- `src/app/launch/scratchcard/mycard/page.js`（新建）— 原 cards tab + in-flight 融入
- `src/app/launch/scratchcard/myticket/page.js`（新建）— 原 tickets tab + payouts 融入
- 删除 `src/app/launch/scratchcard/mine/`（拆分后）

**Mine / Channel**
- `src/app/launch/mine/page.js` — Wallet 区放 GLC 余额 + 兑换（复用 myCoinBase），去 Shared pools
- 提升 `myCoinBase.js` → `src/app/launch/components/myCoinBase.js`（共享）
- `src/app/launch/channel/components/channelList.js` — 去 Total Withdrawn / Global Pending
- `src/app/launch/channel/page.js` — 去 ChannelList（只留 MyChannel）

**管理（8 子路由）**
- `src/app/launch/management/page.js` — 改为 redirect 到 benefit-vault
- `src/app/launch/management/layout.js`（新建）— 子导航 tab 条
- `src/app/launch/management/{benefit-vault,nft-svg,entropy,coin,channel,lottery,scratchcard,partner}/page.js`（新建 8 个）
- 新建管理视图组件：`management/components/{channelAdmin,lotteryAdmin,scratchcardAdmin}.js`

**i18n**
- `messages/en.json` + 其余 6 locale — 补 ScratchCard.mine.tabInflight/tabPayouts、Management 子导航、新视图文案

**语言修复**
- `src/app/layout.js` 或 `src/app/hooks/i18nLocale.js`

---

## Task 0: i18n key 补全（基础，先做）

**Files:**
- Modify: `messages/en.json`
- Modify: `messages/zh-CN.json`, `messages/zh-HK.json`, `messages/fr.json`, `messages/es.json`, `messages/pt.json`, `messages/ja.json`

补缺失 + 新增 key。说明：next-intl 已配 deep-merge 回退英文，故非英文 locale 只需补关键 key，其余自动回退；但 `tabInflight`/`tabPayouts` 这种 UI 必现 key 至少 en + zh-CN 补全。

- [ ] **Step 1: en.json 补 ScratchCard.mine 两个缺失 tab key**

在 `ScratchCard.mine` 子树补（已有 `inflightTitle`/`payouts.title`，新增 tab 短标签）：
```json
"tabInflight": "In-flight",
"tabPayouts": "Payouts",
```

- [ ] **Step 2: en.json 新增 Management 子导航 + 新视图文案**

在 `Management` 子树补：
```json
"nav": {
  "benefitVault": "Benefit & Vault",
  "nftSvg": "NFT SVG",
  "entropy": "Entropy",
  "coin": "GreatLottoCoin",
  "channel": "Channel",
  "lottery": "Lottery",
  "scratchcard": "ScratchCard",
  "partner": "PARTNER Role"
},
"channelAdmin": {
  "title": "Sales Channels",
  "colId": "ID", "colName": "Name", "colAddress": "Address",
  "colAccrued": "Accrued", "colWithdrawn": "Withdrawn", "colPending": "Pending",
  "totalAccrued": "Total Accrued", "totalWithdrawn": "Total Withdrawn",
  "globalPending": "Global Pending", "channels": "Channels",
  "empty": "No channels.", "prev": "Prev", "next": "Next"
},
"lotteryAdmin": {
  "title": "Investment Positions",
  "colId": "Position", "colOwner": "Owner", "colShares": "Shares",
  "empty": "No positions.", "loadOwner": "Load by owner", "ownerPlaceholder": "Owner address..."
},
"scratchcardAdmin": {
  "title": "Paused / Stopped Cards",
  "colId": "Card", "colName": "Name", "colStatus": "Status",
  "colRemaining": "Remaining", "colSupply": "Supply", "colPrice": "Price",
  "empty": "No paused or stopped cards.", "creatorPlaceholder": "Creator address...",
  "loadCreator": "Load by creator"
}
```

- [ ] **Step 3: 顶级 Mine 钱包/兑换文案（复用现有英文硬编码改为 key，可选）**

`Mine` 子树（若不存在则新增；myCoinBase 现用硬编码英文，迁移时保留硬编码亦可——为最小改动，本 plan 保留 myCoinBase 内英文硬编码，不强制 key 化）。**跳过此 step 若选择保留硬编码。**

- [ ] **Step 4: zh-CN.json 同步上述 key**

至少补 `ScratchCard.mine.tabInflight`/`tabPayouts`、`Management.nav.*`、三个 admin 视图 title。中文示例：
```json
"tabInflight": "开奖中", "tabPayouts": "待领取"
"nav": { "benefitVault": "分润与金库", "nftSvg": "NFT SVG", "entropy": "随机数", "coin": "治理币", "channel": "渠道", "lottery": "彩票", "scratchcard": "刮刮卡", "partner": "PARTNER 角色" }
```

- [ ] **Step 5: 其余 5 locale 补 tab key（英文占位，靠回退）**

fr/es/pt/ja/zh-HK 至少补 `ScratchCard.mine.tabInflight`/`tabPayouts`（英文值即可，deep-merge 会用）。`Management.*` 可全靠回退，不强制。

- [ ] **Step 6: 验证 JSON 合法 + 测试**

Run: `cd interface && node -e "['en','zh-CN','zh-HK','fr','es','pt','ja'].forEach(l=>JSON.parse(require('fs').readFileSync('messages/'+l+'.json')))" && pnpm test:run`
Expected: 无 JSON 解析错误；现有用例全绿。

- [ ] **Step 7: Commit**
```bash
git add interface/messages/
git commit -m "i18n(ui-reorg): add scratchcard mine tab keys + management nav/admin-view strings"
```

---

## Task 1: 语言切换 bug 修复（systematic-debugging，先复现）

**Files:**
- Investigate: `src/app/hooks/i18nLocale.js`, `src/app/components/setting.js`, `src/app/layout.js`
- Modify: `src/app/layout.js`（最可能）
- Test: `src/app/hooks/__tests__/i18nLocale.test.jsx`（已存在）

**症状（用户报告）:** 选完语言后再切换"点了没反应"，UI 无可见变化。

- [ ] **Step 1: 复现 — 起 dev 并手动点切换**

Run: `cd interface && pnpm dev`（本地 HTTPS）
打开页面 → 点齿轮 → 切换语言 → 观察：(a) 浏览器 console 有无 `[i18n]` warning；(b) `<html lang>` 是否变；(c) 可见文案是否变。记录现象（哪一项没动）。

- [ ] **Step 2: 定位根因（按假设排查）**

最可能：next-intl v3 `NextIntlClientProvider` 在 `messages` prop **引用变化但 Provider 不重渲染子树**（v3 已知行为，consumer 通过 `useTranslations` 读取的 context 不刷新）。验证手段：在 `layout.js` 给 Provider 临时加 `key={locale}` 看是否立即生效。
次选：`deepMergeMessages` 命中 module 缓存 `messagesList[_locale]` 返回**同一引用**，`setMessages` 同引用不触发渲染（但首次切换应有效，第二次切回才复现——与"选完再切"症状吻合）。
确认根因后再改，不要两个都盲改。

- [ ] **Step 3: 实施修复（以复现为准；以下为最可能修法）**

在 `src/app/layout.js` 给 `NextIntlClientProvider` 加 `key={locale}` 强制按 locale 重挂子树：
```jsx
<NextIntlClientProvider key={locale} locale={locale} messages={messages} timeZone="UTC">
    {children}
</NextIntlClientProvider>
```
若根因是缓存同引用（次选），则改为 `setMessages({ ...merged })` 传新引用——但 `key` 方案更稳，优先。

- [ ] **Step 4: 验证 — 多语言来回切 + 刷新持久化**

Run: 重新 `pnpm dev`，点切换 en→zh-CN→ja→en，每次都应即时变；刷新页面应保留上次选择（localStorage `global-locale`）。
Run: `cd interface && pnpm test:run -- i18nLocale`
Expected: 现有语言 hook 测试全绿（key 方案不改 hook 逻辑，测试不应回归）。

- [ ] **Step 5: Commit**
```bash
git add interface/src/app/layout.js
git commit -m "fix(i18n): force locale re-mount so language switch applies without reload"
```

---

## Task 2: 主菜单顺序（Vault 移到 Channel 后）

**Files:**
- Modify: `src/app/launch/template.js:26-30`

- [ ] **Step 1: 调整 sharedNav 顺序**

把 `template.js` 的 `sharedNav` 改为 Mine → Channel → Vault：
```javascript
const sharedNav = [
    { title: 'Mine',     name: 'mine',     href: '/launch/mine' },
    { title: 'Channel',  name: 'channel',  href: '/launch/channel' },
    { title: 'Vault',    name: 'vault',    href: '/launch/vault' },
];
```

- [ ] **Step 2: 验证 build + 目视**

Run: `cd interface && pnpm build`
Expected: 构建通过。dev 下顶栏顺序为 Lottery · ScratchCard · Mine · Channel · Vault · Management。

- [ ] **Step 3: Commit**
```bash
git add interface/src/app/launch/template.js
git commit -m "feat(nav): move Vault after Channel in main menu"
```

---

## Task 3: 彩票去 Explore + Issue 页加奖池信息

**Files:**
- Modify: `src/app/launch/lottery/layout.js:7-12`
- Modify: `src/app/launch/lottery/issue/page.js`
- Delete: `src/app/launch/lottery/explore/`（整目录）

- [ ] **Step 1: 彩票子导航去 Explore**

`lottery/layout.js` 的 `subNav` 去掉 explore 项：
```javascript
const subNav = [
    { title: 'Issue',      name: 'issue',      href: '/launch/lottery/issue' },
    { title: 'Mine',       name: 'mine',       href: '/launch/lottery/mine' },
    { title: 'Investment', name: 'investment', href: '/launch/lottery/investment' },
];
```

- [ ] **Step 2: Issue 页加奖池概览卡（复用 usePrizePool）**

在 `lottery/issue/page.js` 顶部加一个奖池概览。复用 investment/deposit.js 的取数模式（hook 路径 `@/launch/hooks/contracts/PrizePool`，函数 `getContractPool` / `getTotalPoolRemaining`）。在页面组件内加：
```javascript
import usePrizePool from '@/launch/hooks/contracts/PrizePool';
import Card from '@/launch/components/card';
import Metric, { MetricList } from '@/launch/components/metric';
import { formatAmount } from '@/launch/hooks/globalVars';
// ...组件内：
const { getContractPool, getTotalPoolRemaining } = usePrizePool();
const [pool, setPool] = useState({ contract: 0n, remaining: 0n });
useEffect(() => {
    let alive = true;
    (async () => {
        const [cp, tr] = await Promise.all([getContractPool(), getTotalPoolRemaining()]);
        if (!alive) return;
        setPool({ contract: BigInt(cp ?? 0), remaining: BigInt(tr ?? 0) });
    })();
    return () => { alive = false; };
}, []);
const totalPool = pool.contract + pool.remaining;
const jackpot = totalPool * 40n / 100n; // 头奖 = 总奖池 40%
```
在 JSX 顶部渲染：
```jsx
<Card title={t('poolOverviewTitle')}>
    <MetricList>
        <Metric label={t('totalPool')}><span className="font-mono text-fg">{formatAmount(totalPool, 18)} GLC</span></Metric>
        <Metric label={t('jackpotPool')}><span className="font-mono text-accent-cyan">{formatAmount(jackpot, 18)} GLC</span></Metric>
    </MetricList>
</Card>
```
（i18n：在彩票 issue 用的命名空间补 `poolOverviewTitle`/`totalPool`/`jackpotPool`；用 `t` 实际命名空间以页面现有 `useTranslations(...)` 为准——读文件确认命名空间后补 en/zh-CN key。）

- [ ] **Step 3: 删除 explore 目录**

Run: `cd interface && rm -rf src/app/launch/lottery/explore`
注意：检查是否有其他文件 import `lottery/explore/components/greatCoin` 或 `prizePool`——`management/page.js:12` import 了 `@/launch/lottery/explore/components/greatCoin`。**删除前先把 greatCoin 组件移到安全位置**（见 Task 9 coin 子路由会用到 GreatCoin）。

Run: `cd interface && grep -rn "lottery/explore" src/`
Expected: 确认除 management 外无残留引用；management 的引用在 Task 9 处理。**若 management 仍引用，先做 Task 9 的 greatCoin 迁移再删目录。**

- [ ] **Step 4: 验证**

Run: `cd interface && pnpm build`
Expected: 构建通过，无 explore 相关 import 报错。

- [ ] **Step 5: Commit**
```bash
git add interface/src/app/launch/lottery/
git commit -m "feat(lottery): drop Explore tab, surface total/jackpot pool on Issue page"
```

---

## Task 4: 彩票 Mine 精简为 My Ticket

**Files:**
- Modify: `src/app/launch/lottery/mine/page.js`

- [ ] **Step 1: 去掉 coins/channel tab，标题改 My Ticket，只渲染 Tickets**

把 `TABS` 数组缩为单项或直接去 tab 结构。删除 `CoinsContent`/`ChannelContent` 辅助组件及其 import（`MyCoinBase`、`MyChannelCoin`）。页面直接渲染 `<Tickets />`，页面标题文案改为 "My Ticket"。
（保留 `Tickets` 组件及其 import 不动。）

- [ ] **Step 2: 验证**

Run: `cd interface && grep -n "MyCoinBase\|MyChannelCoin" src/app/launch/lottery/mine/page.js`
Expected: 无输出（引用已删）。
Run: `pnpm build`
Expected: 通过。

- [ ] **Step 3: Commit**
```bash
git add interface/src/app/launch/lottery/mine/page.js
git commit -m "feat(lottery): strip Mine to tickets-only, retitle My Ticket"
```

---

## Task 5: 彩票 Investment 去掉 Contract Pool / Total Pool Remaining 展示

**Files:**
- Modify: `src/app/launch/lottery/investment/components/deposit.js:93-100`

- [ ] **Step 1: 删除 Metric 展示块（保留取数 state/hook 不动，避免连带破坏）**

删除 deposit.js 中 lines 93-100 的 `<MetricList>` 块（Contract Pool / Total Pool Remaining 两个 Metric）。保留 `getContractPool`/`getTotalPoolRemaining` 的 hook 解构与 `refresh` 逻辑不删（无害；若 lint 报未使用变量，则一并移除 `contractPool`/`totalRemaining` state 及其 setter 调用，但保留 hook 解构供潜在复用——以 lint 结果为准）。

- [ ] **Step 2: 验证 lint + build**

Run: `cd interface && pnpm lint && pnpm build`
Expected: 通过；若 lint 报 unused，按上一步处理。

- [ ] **Step 3: Commit**
```bash
git add interface/src/app/launch/lottery/investment/components/deposit.js
git commit -m "feat(lottery): hide Contract Pool / Total Pool Remaining on new-position card"
```

---

## Task 6: 刮刮卡 Explore 只显示 Active + 去筛选

**Files:**
- Modify: `src/app/launch/scratchcard/explore/page.js`

- [ ] **Step 1: 移除状态筛选按钮组（lines ~159-179）**

删除 active/paused/stopped/all 的按钮组 JSX。

- [ ] **Step 2: 移除 coin 筛选下拉（lines ~181-190）**

删除 `<select value={coinFilter}...>` 块及 `coinFilter`/`setCoinFilter` state、`coinOptions` 计算。

- [ ] **Step 3: 过滤逻辑硬钉 active**

把 filtered 逻辑（lines ~120-124）改为只保留 active：
```javascript
const filtered = useMemo(
    () => enriched.filter((e) => e.status === 'active'),
    [enriched],
);
```
删除 `statusFilter`/`setStatusFilter` state（line 45）。

- [ ] **Step 4: 验证 lint + build**

Run: `cd interface && pnpm lint && pnpm build`
Expected: 通过，无 unused 变量。

- [ ] **Step 5: Commit**
```bash
git add interface/src/app/launch/scratchcard/explore/page.js
git commit -m "feat(scratchcard): Explore shows only Active cards, drop status/coin filters"
```

---

## Task 7: 刮刮卡 Issue 改 4 步 + paytoken 进 Step4 + 参考彩票币种 + 输入样式统一

**Files:**
- Modify: `src/app/launch/scratchcard/issue/page.js`

- [ ] **Step 1: 输入样式对齐彩票（去 /50 透明）**

`issue/page.js:77-82` 的 `inputCls`：把 `bg-bg-overlay/50` 改为 `bg-bg-overlay`：
```javascript
const inputCls = cn(
    'w-full bg-bg-overlay border border-border-subtle rounded',
    'px-3 py-2 text-sm font-mono text-fg',
    'focus:outline-none focus:border-accent-cyan/50',
    'placeholder:text-fg-muted/50',
);
```
同时检查页面内其他 inline `bg-bg-overlay/50` 的 select/input，统一去 `/50`。

- [ ] **Step 2: 币种列表参考彩票（全 CoinList，含 GLC）**

把 `stableCoinList`（lines 115-118，按 `ScratchCardPayCoins` 过滤）改为全币种（对齐彩票 `Object.keys(CoinList)`）：
```javascript
const payCoinList = useMemo(() => Object.keys(CoinList), [CoinList]);
```
（移除对 `ScratchCardPayCoins` 的 import 若不再使用。）

- [ ] **Step 3: 删除 Step4 Card Design（lines ~410-420）**

删除 `{/* STEP 04 · card design preview */}` 整个 `<Section>` 块（含 `CardArtwork`）。移除不再使用的 `CardArtwork` import。

- [ ] **Step 4: paytoken 从 Step1 移到确认步**

从 Step1（lines ~298-306）剪切 CoinPicker 块，移到原 Step5（现在变 Step4 确认步）内、发行按钮之前。CoinPicker 改用彩票口径 + 新币种列表：
```jsx
<div className="flex flex-col gap-1.5">
    <label className="text-xs uppercase tracking-wider text-fg-muted">{t('labelPayToken')}</label>
    <CoinPicker
        value={payCoin.name || ''}
        options={payCoinList}
        onChange={changeCoin}
        sheetTitle={t('coinPickerTitle')}
    />
</div>
```

- [ ] **Step 5: 重编号 Step header（4 步）**

把原 Step5 的 `StepHeader index={5}` 改为 `index={4}`，并核对 `stepLabel`/步骤标题文案（`step04Title`/`step04Subtitle` 现属 Card Design，需复用为确认步或调整 i18n key）。统一 4 步：1 基本信息 / 2 奖档 / 3 概率预览 / 4 确认+paytoken+发行。更新对应 i18n 标题 key（en + zh-CN）。

- [ ] **Step 6: 验证 — paytoken 仍正确驱动发行**

Run: `cd interface && pnpm lint && pnpm build`
Expected: 通过。dev 下走查：Step1 无 paytoken；Step4 选币种（含 GLC）后可发行；发行交易携带正确 payToken。
Run: `pnpm test:run`
Expected: 现有 scratchcard 相关用例不回归（若有针对 issue 步骤的测试需同步更新）。

- [ ] **Step 7: Commit**
```bash
git add interface/src/app/launch/scratchcard/issue/page.js interface/messages/
git commit -m "feat(scratchcard): 4-step issue, paytoken in confirm step w/ GLC, unify input bg"
```

---

## Task 8: 刮刮卡 Mine 拆成 My Card / My Ticket 两个子路由

**Files:**
- Create: `src/app/launch/scratchcard/mycard/page.js`
- Create: `src/app/launch/scratchcard/myticket/page.js`
- Modify: `src/app/launch/scratchcard/layout.js:7-12`
- Delete: `src/app/launch/scratchcard/mine/`

- [ ] **Step 1: 子导航改为 Explore / My Card / My Ticket / Issue / Manage**

`scratchcard/layout.js` 的 `subNav`：
```javascript
const subNav = [
    { title: 'Explore',   name: 'explore',   href: '/launch/scratchcard/explore' },
    { title: 'My Card',   name: 'mycard',    href: '/launch/scratchcard/mycard' },
    { title: 'My Ticket', name: 'myticket',  href: '/launch/scratchcard/myticket' },
    { title: 'Issue',     name: 'issue',     href: '/launch/scratchcard/issue' },
    { title: 'Manage',    name: 'manage',    href: '/launch/scratchcard/manage' },
];
```

- [ ] **Step 2: 新建 mycard/page.js — 移植 MyCardsTab + 融入 in-flight**

把原 `scratchcard/mine/page.js` 的 `MyCardsTab`（lines 227-387）+ 顶层 draw/retry/reveal 逻辑（`onReveal`/`onRetry`、`useDrawActions`/`useDrawWatcher`/`useEntropyFee` 等 hook 解构）抽到新 `mycard/page.js`。In-flight draws 不再单 tab：在每张 card 卡片内、若该 card 有 pending draw（`watcher.watched` 按 tokenId 匹配）则展示一个内嵌的 in-flight 状态块（复用 `PendingDrawList` 或精简渲染 + onReveal/onRetry 按钮）。保留所有现有 hook wiring（contract address / abi / payout）。

- [ ] **Step 3: 新建 myticket/page.js — 移植 MyTicketsTab + 融入 payouts**

把原 `MyTicketsTab`（lines 389-497）抽到新 `myticket/page.js`。Pending payouts 不再单 tab：在票列表上方或下方内嵌一个 payout 区（移植 `PendingPayoutsTab` 的 `scPool.pendingPayoutOf` + `claimPayout` 逻辑），有欠款才显示。保留 `useScratchCardNFT`/`useScratchCardPrizePool` wiring。

- [ ] **Step 4: 删除旧 mine 目录 + 修引用**

Run: `cd interface && grep -rn "scratchcard/mine" src/`
处理残留引用：`src/app/launch/mine/page.js`（Shared pools 链接，Task 11 会删整块）；其他指向 `/launch/scratchcard/mine` 的 Link 改为 `/launch/scratchcard/mycard`（如 issue 页 empty hint、explore 页跳转）。
Run: `rm -rf src/app/launch/scratchcard/mine`

- [ ] **Step 5: 验证**

Run: `cd interface && pnpm lint && pnpm build`
Expected: 通过；无 `scratchcard/mine` 残留引用。
dev 走查：My Card 页显示卡 + 卡内 in-flight；My Ticket 页显示票 + payout。

- [ ] **Step 6: Commit**
```bash
git add interface/src/app/launch/scratchcard/
git commit -m "feat(scratchcard): split Mine into My Card / My Ticket sub-routes, inline in-flight & payouts"
```

---

## Task 9: 管理界面拆 8 个 URL 子路由

**Files:**
- Create: `src/app/launch/management/layout.js`
- Modify: `src/app/launch/management/page.js`（改 redirect）
- Create: 8 个子路由 `page.js`
- Move: `lottery/explore/components/greatCoin.js` → `management/components/greatCoin.js`（或共享位置），修 import
- Modify: `management/template.js`（保持 owner 守卫；template 自动覆盖嵌套路由）

注：App Router 中 `template.js`/`layout.js` 自动应用于所有嵌套子路由，故 owner 守卫无需每个子页重复。

- [ ] **Step 1: 先迁移 greatCoin 组件（解 Task 3 删 explore 的依赖）**

把 `src/app/launch/lottery/explore/components/greatCoin.js` 移到 `src/app/launch/components/greatCoin.js`（共享位置）。全局改 import：
Run: `cd interface && grep -rln "lottery/explore/components/greatCoin" src/`
把命中的（`management/page.js` 等）import 路径改为 `@/launch/components/greatCoin`。
Run: `git mv src/app/launch/lottery/explore/components/greatCoin.js src/app/launch/components/greatCoin.js`

- [ ] **Step 2: 新建 management/layout.js（子导航 tab 条）**

```jsx
'use client';
import Link from 'next/link';
import { useSelectedLayoutSegment } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';

const subNav = [
    { name: 'benefit-vault', key: 'benefitVault' },
    { name: 'nft-svg',       key: 'nftSvg' },
    { name: 'entropy',       key: 'entropy' },
    { name: 'coin',          key: 'coin' },
    { name: 'channel',       key: 'channel' },
    { name: 'lottery',       key: 'lottery' },
    { name: 'scratchcard',   key: 'scratchcard' },
    { name: 'partner',       key: 'partner' },
];

export default function ManagementLayout({ children }) {
    const segment = useSelectedLayoutSegment();
    const t = useTranslations('Management.nav');
    return (
        <div>
            <nav className="flex flex-wrap items-center gap-1 mb-4 pb-2 border-b border-border-subtle">
                <span className="text-[0.72rem] font-semibold uppercase tracking-[0.18em] text-fg-muted mr-3">Management</span>
                {subNav.map((item) => (
                    <Link key={item.name} href={`/launch/management/${item.name}`}
                        className={cn('px-3 py-1.5 rounded-md text-sm transition-all',
                            'text-fg-secondary hover:text-fg hover:bg-bg-overlay',
                            item.name === segment && 'text-fg bg-bg-overlay shadow-[inset_0_0_0_1px_var(--border-subtle)]')}>
                        {t(item.key)}
                    </Link>
                ))}
            </nav>
            {children}
        </div>
    );
}
```
注意：`management/template.js`（owner 守卫）保留——template + layout 可共存，template 在外层守卫，layout 渲染子导航。

- [ ] **Step 3: management/page.js 改为 redirect 到 benefit-vault**

```jsx
import { redirect } from 'next/navigation';
export default function Management() {
    redirect('/launch/management/benefit-vault');
}
```
（静态导出下 `redirect` 行为：若不可用，则改为 client `useEffect` + `router.replace`，或直接渲染 benefit-vault 内容。实现时验证静态导出兼容性；保险做法是 page.js 直接渲染 `<BenefitVaultPage/>` 内容。）

- [ ] **Step 4: 新建 4 个复用型子路由 page.js**

`benefit-vault/page.js`：
```jsx
'use client';
import BenefitRateM from '../components/benefitRateM';
import VaultM from '../components/vaultM';
export default function Page() {
    return <div className="py-2 flex flex-col gap-4"><BenefitRateM /><VaultM /></div>;
}
```
`nft-svg/page.js`：渲染 `<NftSvgM />`。
`entropy/page.js`：渲染 `<EntropyM />`。
`partner/page.js`：渲染 `<PartnerRoleM />`。
（各自 import 路径 `../components/xxx`，wrapper div 同 benefit-vault。）

- [ ] **Step 5: 新建 coin/page.js（Recover + Mint/Burn Test）**

```jsx
'use client';
import { useChainId } from 'wagmi';
import { useTranslations } from 'next-intl';
import useAddress from '@/launch/hooks/address';
import GreatCoin from '@/launch/components/greatCoin';
import CoinManagement from '../components/coinM';
import MintCoinBase from '../minttestcoin/components/mintCoinBase';

const TEST_CHAINS = [31337, 84532, 421614];
export default function Page() {
    const chainId = useChainId();
    const t = useTranslations('Management.coinRecover');
    const { GreatCoinContractAddress } = useAddress();
    const isTestChain = TEST_CHAINS.includes(Number(chainId));
    return (
        <div className="py-2 flex flex-col gap-4">
            <GreatCoin title={t('cardTitle')}><CoinManagement /></GreatCoin>
            {isTestChain && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <MintCoinBase coinAddress={GreatCoinContractAddress} coinName="GreatLottoCoin" />
                </div>
            )}
        </div>
    );
}
```
（`mintCoinBase` 已含 mint + burn 两张卡，满足第六.4。）

- [ ] **Step 6: 验证复用子路由 + owner 守卫**

Run: `cd interface && pnpm build`
Expected: 通过。dev 下以 owner 账号访问 `/launch/management/benefit-vault` 等可见；非 owner 见守卫卡。8 个 tab 可深链接切换。

- [ ] **Step 7: Commit**
```bash
git add interface/src/app/launch/management/ interface/src/app/launch/components/greatCoin.js
git commit -m "feat(management): split into 8 URL sub-routes (reuse cards) + sub-nav layout"
```

---

## Task 10: 三个新建管理视图（channel / lottery / scratchcard）

**Files:**
- Create: `src/app/launch/management/components/channelAdmin.js`
- Create: `src/app/launch/management/components/lotteryAdmin.js`
- Create: `src/app/launch/management/components/scratchcardAdmin.js`
- Create: `src/app/launch/management/{channel,lottery,scratchcard}/page.js`
- 可能 Modify: `src/app/launch/hooks/contracts/SalesChannel.js`（补 per-channel accruedOf/withdrawnOf 若未导出）

### 10a: channel 管理视图（渠道分润/提取明细）

- [ ] **Step 1: 确认/补 SalesChannel hook 接口**

Run: `cd interface && grep -n "accruedOf\|withdrawnOf\|getChannelsPaged\|getChannelCount\|totalAccrued\|totalWithdrawn" src/app/launch/hooks/contracts/SalesChannel.js`
若 `accruedOf`/`withdrawnOf`（per-channel address 维度）未导出，按现有 hook 模式补两个 view 调用（读 ABI 已有的 `accruedOf(address)`/`withdrawnOf(address)`）。纯前端补 hook，不动合约。

- [ ] **Step 2: 新建 channelAdmin.js**

基于现有 `channelList.js` 的分页/取数模式，新建管理视图：保留全局 Total Accrued / Total Withdrawn / Global Pending / Channels（管理界面要看全局），表格列扩展为 ID / Name / Address / Accrued / Withdrawn / Pending（每行用 `accruedOf(chn)`/`withdrawnOf(chn)` 取数）。分页复用 `getChannelsPaged`。i18n 用 `Management.channelAdmin.*`。

- [ ] **Step 3: 新建 channel/page.js 渲染 channelAdmin**

```jsx
'use client';
import ChannelAdmin from '../components/channelAdmin';
export default function Page() { return <div className="py-2"><ChannelAdmin /></div>; }
```

### 10b: lottery 管理视图（仓位列表）

- [ ] **Step 4: 新建 lotteryAdmin.js**

用 InvestmentPosition ABI 的枚举接口（`getPositionsByOwner(owner)` 或全局枚举）。注意：ABI 提供 `getPositionsByOwner(address)` / `tokenOfOwnerByIndex(address,index)` / `balanceOf(address)`——均为 owner 维度，无全局枚举。**管理「所有仓位列表」需按 owner 查询输入**：提供一个 owner 地址输入框 + "Load by owner" 按钮，查该 owner 全部仓位（id + shares + data）。若需真正全局列表而合约无全局枚举接口，**先反馈用户**（设计文档已标此风险）。i18n 用 `Management.lotteryAdmin.*`。

- [ ] **Step 5: 新建 lottery/page.js 渲染 lotteryAdmin**

同 10a Step3 模式。

### 10c: scratchcard 管理视图（暂停/停止卡 + 发行情况）

- [ ] **Step 6: 确认 getCardOverviewBatch hook**

Run: `cd interface && grep -rn "getCardOverviewBatch\|balanceOfCardsByCreator\|tokenOfCreatorByIndex" src/app/launch/hooks/`
确认 ScratchCard hook 是否导出 `getCardOverviewBatch`（ABI 在 ScratchCard.json 而非 NFT）。NFT hook 已有 `balanceOfCardsByCreator`/`tokenOfCreatorByIndex`。若 batch 未导出则补 hook（纯前端读 ABI）。

- [ ] **Step 7: 新建 scratchcardAdmin.js**

按 creator 地址输入 + "Load by creator" 枚举该 creator 全部卡（`balanceOfCardsByCreator` + `tokenOfCreatorByIndex` 取 id，`getCardOverview`/`getCardOverviewBatch` 取详情，含已 Stopped），前端筛 status ∈ {paused, stopped}（复用 `getCardStatus`）。表格列：Card # / Name / Status / Remaining / Supply / Price。展示发行情况（totalSupply / remaining / createdAt）。i18n 用 `Management.scratchcardAdmin.*`。

- [ ] **Step 8: 新建 scratchcard/page.js 渲染 scratchcardAdmin**

同模式。

- [ ] **Step 9: 验证三视图 + build**

Run: `cd interface && pnpm lint && pnpm build`
Expected: 通过。dev 下 owner 访问三个管理子页，输入地址可加载对应列表。

- [ ] **Step 10: Commit**
```bash
git add interface/src/app/launch/management/ interface/src/app/launch/hooks/
git commit -m "feat(management): add channel/lottery/scratchcard admin views"
```

---

## Task 11: 顶级 Mine — Wallet GLC 兑换 + 去 Shared pools

**Files:**
- Move: `src/app/launch/lottery/mine/components/myCoinBase.js` → `src/app/launch/components/myCoinBase.js`
- Modify: `src/app/launch/mine/page.js`
- 检查: 彩票 Mine 已在 Task 4 去掉 myCoinBase 引用

- [ ] **Step 1: 提升 myCoinBase 为共享组件**

Run: `cd interface && git mv src/app/launch/lottery/mine/components/myCoinBase.js src/app/launch/components/myCoinBase.js`
检查 myCoinBase 内 import 路径（`@/launch/hooks/coin`、`@/launch/hooks/contracts/base/GreatLottoCoinBase` 等用 `@/` 别名，移动后不受影响）。

- [ ] **Step 2: 顶级 Mine 加 GLC 兑换区，去 Shared pools**

改 `src/app/launch/mine/page.js`：
- import `MyCoinBase from '@/launch/components/myCoinBase'`
- 在 Wallet balances 卡之外/之内加一个 `<Card title="GLC">...<MyCoinBase /></Card>`（GLC 余额 + 兑换 USDC）
- 删除整个 `Shared pools (informational)` 卡（lines 80-95）及 `Link`/`Button` 相关 import（若不再使用）。

- [ ] **Step 3: 验证彩票 Mine 不再引用旧路径**

Run: `cd interface && grep -rn "lottery/mine/components/myCoinBase" src/`
Expected: 无输出（Task 4 已去引用；旧文件已 git mv）。

- [ ] **Step 4: 验证 build + dev 走查**

Run: `cd interface && pnpm lint && pnpm build`
Expected: 通过。dev 下顶级 Mine 显示钱包余额 + GLC 余额 + 兑换 USDC；无 Shared pools。

- [ ] **Step 5: Commit**
```bash
git add interface/src/app/launch/
git commit -m "feat(mine): promote GLC withdraw to top-level Mine, drop Shared pools"
```

---

## Task 12: Channel 页精简

**Files:**
- Modify: `src/app/launch/channel/components/channelList.js:80-85`
- Modify: `src/app/launch/channel/page.js`

- [ ] **Step 1: channelList 去 Total Withdrawn / Global Pending**

删除 `channelList.js` lines 80-85 的两个 Metric（`totalWithdrawn`、`globalPending`）。保留 `totalAccrued` + `channels`。若 `globalPending`/`withdrawn` 变量变 unused 则一并清理（含 hook 解构 `totalWithdrawn`）。

- [ ] **Step 2: channel/page.js 去 ChannelList，只留 MyChannel**

改 `channel/page.js`：
```jsx
'use client';
import MyChannel from './components/myChannel';
export default function SalesChannel() {
    return (
        <div className="py-2 flex flex-col gap-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4"><MyChannel /></div>
        </div>
    );
}
```
（移除 `ChannelList` import。管理界面的 channelAdmin（Task 10a）已承接列表。）

- [ ] **Step 3: 确认 channelList 仍被管理界面引用**

注：Task 10a 新建的是 `channelAdmin.js`（独立），原 `channelList.js` 若管理界面不再用则可删。检查：
Run: `cd interface && grep -rn "channelList" src/`
若仅剩自身/无引用，可删 `channelList.js`；否则保留。以 grep 结果为准。

- [ ] **Step 4: 验证**

Run: `cd interface && pnpm lint && pnpm build`
Expected: 通过。dev 下 Channel 页只剩 MyChannel。

- [ ] **Step 5: Commit**
```bash
git add interface/src/app/launch/channel/
git commit -m "feat(channel): drop public Channel List + global withdrawn/pending metrics"
```

---

## Task 13: 全量验证 + 回归

**Files:** 无（验证）

- [ ] **Step 1: lint + 单测 + 构建**

Run: `cd interface && pnpm lint && pnpm test:run && pnpm build`
Expected: 三者全绿；静态导出 `out/` 生成无报错。

- [ ] **Step 2: 关键路径 dev 走查（清单）**

逐项确认：
1. 语言切换即时生效 + 刷新持久化（7 语言）
2. 顶栏顺序 Lottery/SC/Mine/Channel/Vault/Management
3. 彩票：无 Explore tab；Issue 顶部有总奖池/头奖；Mine 只有 ticket；Investment 无 Contract/Remaining
4. 刮刮卡：Explore 只 Active 无筛选；Issue 4 步 paytoken 在 Step4 含 GLC，输入框背景统一；My Card/My Ticket 两子导航，in-flight/payout 内嵌
5. Mine：GLC 余额 + 兑换；无 Shared pools
6. Channel：只 MyChannel
7. Management：8 子路由可深链接，owner 守卫生效；channel/lottery/scratchcard 管理视图可加载

- [ ] **Step 3: 检查无残留死引用**

Run: `cd interface && grep -rn "lottery/explore\|scratchcard/mine\|lottery/mine/components/myCoinBase\|Shared pools" src/`
Expected: 无输出（或仅注释）。

- [ ] **Step 4: 最终 commit（若有走查修复）**
```bash
git add -A interface/
git commit -m "chore(ui-reorg): final verification fixes"
```

---

## 风险 / 待反馈点（实现中遇到先停下问用户）

1. **lottery 全局仓位枚举**：InvestmentPosition ABI 只有 owner 维度枚举（`getPositionsByOwner`），无全局"所有仓位"接口。管理 lottery 视图改为"按 owner 地址查询"。若用户坚持要全局列表 → 需合约加接口（超出纯前端范围），**先反馈**。
2. **scratchcard `getCardOverviewBatch`**：确认在 ScratchCard 合约 hook 已导出；未导出则补前端 hook（纯前端读 ABI）。
3. **静态导出下 `redirect()`**：`management/page.js` 的 server redirect 在 `output: 'export'` 下可能不可用；保险方案直接渲染 benefit-vault 内容或 client `router.replace`。
4. **语言 bug 根因**：Task 1 以实际复现为准；若不是 next-intl 重渲染问题（key 方案），按 Step 2 次选（缓存同引用）改。

## 测试策略

- 现有 Vitest 用例（`pnpm test:run`）不回归为硬性门槛。
- 语言 hook 测试（`i18nLocale.test.jsx`）保持绿（key 方案不改 hook）。
- 改动主要是 UI 重组，单测覆盖有限；以 `pnpm build` + dev 走查 + 现有测试不回归为验收主线。
- 如有 anvil（`pnpm test:contract`）/ e2e（`pnpm e2e`）环境，跑刮刮卡发行 + 彩票购买核心流程确认 paytoken/奖池改动未破。
