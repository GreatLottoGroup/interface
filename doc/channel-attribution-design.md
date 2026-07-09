# 渠道归因持久化设计方案（Channel Attribution）

- **仓库**：`interface`
- **日期**：2026-07-09
- **状态**：方案待实现
- **涉及面**：纯前端（无合约改动）；跨 root layout + /launch layout + 两条购买流 + 渠道管理页

---

## 1. 背景与问题

销售渠道（SalesChannel）通过 `?chn=<id>` 携带渠道 id 进行归因：用户带参进站 → 购买时把 `channelId` 传入合约 → 合约按渠道分润。

**问题**：渠道参数目前**只活在 URL 里**，没有任何持久化。站内导航全部走 `next/link <Link>`，而 App Router 的 `<Link>` 默认不保留 query。用户从带 `?chn=1` 的落地页点任意一跳，参数即丢失，`channelId` 回落 `0`，**归因断链**。

## 2. 现状诊断

| 位置 | 行为 | 问题 |
|---|---|---|
| `src/app/launch/lottery/buy-ticket/components/channel.js:17` | `new URL(window.location.href).searchParams.get('chn')`，`useEffect([])` 只在 mount 读一次，解析成 `Number` | 非反应式；导航后 remount 回落 `useState(0)` |
| `src/app/launch/scratchcard/card/page.js:71` | `useSearchParams().get('chn')`，反应式，解析成 `BigInt` | 跟随当前 URL，但不持久化；掉参即回落 `0n` |
| 全站 | 无 localStorage / cookie / context 存渠道 | 参数一跳即丢 |
| 类型 | 彩票用 `Number 0`，刮刮卡用 `BigInt 0n` | 两条流各自解析，实现分叉 |

**根因**：把「渠道归因」当成 URL 的一次性信号在用。修复的正解是把它升级为一个**独立的持久化归因层**。

## 3. 设计目标

1. 用户带 `?chn=<id>` 进站后，**无论怎么站内跳转 / 刷新 / 关标签重开**（30 天内），购买时都能读到正确 `channelId`。
2. **不需要给每个 `<Link>` 补 `chn`**（那个方案太脆，漏一个链接就断链）。
3. 归因层是**单一 source-of-truth**，两条购买流共用，消灭类型分叉。
4. 渠道方能在渠道管理页看到并**一键复制**自己的推广链接。
5. 购买页体现当前渠道，但**弱化展示**，不干扰主流程。

## 4. 归因策略（已定）

| 维度 | 策略 | 说明 |
|---|---|---|
| 归因模型 | **最后触点（last-touch）** | URL 出现有效 `chn` 即覆盖已存渠道；用户最近点的推广链接说了算 |
| 有效期 | **固定 30 天（滑动窗口）** | localStorage + TTL；每次带有效 `chn` 进来刷新 `ts` |
| 有 `chn`（有效） | 覆盖存储、刷新 `ts` | last-touch |
| 无 `chn`（自然流量） | 保持存储不动 | 这正是「导航不丢参」的关键 |
| `chn=0` / 非正整数 | 忽略，不覆盖 | |
| 存储已过期（>30d） | 清除，回落 `0` | |

## 5. 架构总览

因为推广链接的落地页包含**营销首页** `${origin}?chn=<id>`（在根布局下，**无 wagmi**），捕获与校验必须分两层：

```
${origin}?chn=1              ${origin}/launch/...?chn=1
        │                              │
        ▼                              ▼
┌───────────────────────────────────────────────────┐
│ root layout  src/app/layout.js  (无 wagmi)         │
│   <ChannelCapture/>  ← 站点级捕获                    │
│   读 ?chn → 有效正整数则写 localStorage(last-touch)  │  ← 写路径（不校验）
└───────────────────────────────────────────────────┘
                       │ localStorage 同源共享
                       ▼
┌───────────────────────────────────────────────────┐
│ /launch layout  src/app/launch/layout.js  (有 wagmi)│
│   <ChannelAttributionProvider>  ← 归因解析           │
│     读 storage → getChannelById 校验(缓存) → TTL     │  ← 读路径（校验）
│     暴露 { channelId, channelData, source }          │
└───────────────────────────────────────────────────┘
             │                         │
             ▼                         ▼
   lottery buy 流              scratchcard buy 流
   issueParam.channelId        buyParam.channelId
   + 弱化展示 tag               + 弱化展示 tag
```

- **写路径（捕获）**：站点级，无需链上校验（首页没有 wagmi）。只做「格式合法即写入」。**主要为营销首页 `${origin}?chn=` 落地服务**（首页无 wagmi、Provider 够不着）。
- **读路径（解析）**：仅 /launch 下，有 wagmi，做链上校验 + TTL + 类型统一。**Provider 自给自足**：自己反应式读当前 URL 的 `?chn`（URL 优先），URL 无参才回落 localStorage —— **不依赖 `ChannelCapture` 的 effect 先跑**（见 §6.2 说明的首帧竞态）。

> **⚠️ 校验是「防 revert」的硬需求，不是纯展示**（review MAJOR）：合约侧 `PrizePoolBase._distributeChannelAndSalesBenefits` 对 `channelId > 0` 会调 `_channelBenefitTransfer`，未注册 id（零地址）**直接 revert `SalesChannelInvalid`**（`infrastructure/contracts/base/PrizePoolBase.sol:201-205,238-239`）。所以「未知渠道归因为 0」**只在读路径把它 gate 成 `0n` 之后才成立**。**铁律：任何消费方都不得把未经 Provider 校验的原始 id 直接塞进 `buyParam`/`issueParam`**（否则每笔这样的购买都会 revert）。`ChannelCapture` 写入不校验是安全的，前提正是这条铁律。

## 6. 组件设计

### 6.1 站点级捕获 `ChannelCapture`

新增 `src/app/components/channelCapture.js`（放 root 级 components，因为要在根布局用）：

```jsx
'use client';
import { useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { writeChannelAttribution } from '@/lib/channelAttribution';

// 反应式捕获：任何 URL 带 ?chn 变化都写入（外部进站 = 整页加载；同标签换链接也覆盖）
export default function ChannelCapture() {
    const sp = useSearchParams();
    useEffect(() => {
        const raw = sp?.get('chn');
        const n = Number(raw);
        if (raw && Number.isInteger(n) && n > 0) {
            writeChannelAttribution(n); // last-touch 覆盖 + 刷新 ts
        }
    }, [sp]);
    return null;
}
```

挂载于根布局 `src/app/layout.js`，用 `<Suspense>` 包裹（静态导出下 `useSearchParams` 消费方需 Suspense 边界）：

```jsx
<body>
    <Suspense fallback={null}><ChannelCapture /></Suspense>
    {children}
</body>
```

> 备选：若不想引入 Suspense，`ChannelCapture` 可改为 `useEffect(() => { const chn = new URLSearchParams(window.location.search).get('chn'); ... }, [])`，只在整页加载时捕获（外部推广点击都是整页加载，够用）。**推荐 `useSearchParams` 版**以覆盖同标签换链接的边缘场景。

### 6.2 归因解析层 `channelAttribution.js` lib + Provider

**纯函数存取层** `src/app/lib/channelAttribution.js`（SSR-safe，复用 `lib/pendingDraws.js` 的 `window` 守卫 + try/catch 模式）：

```js
const KEY = 'channel-attribution';        // 同源全局，不按 account/chain 分（渠道归因与钱包无关）
const TTL_MS = 30 * 24 * 60 * 60 * 1000;  // 30 天

export function writeChannelAttribution(id) {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(KEY, JSON.stringify({ id: Number(id), ts: Date.now() }));
    } catch {}
}

export function readChannelAttribution() {
    if (typeof window === 'undefined') return null;
    try {
        const rec = JSON.parse(window.localStorage.getItem(KEY) || 'null');
        if (!rec || !(rec.id > 0)) return null;
        if (Date.now() - rec.ts > TTL_MS) {          // 30d 过期
            window.localStorage.removeItem(KEY);
            return null;
        }
        return rec.id; // number
    } catch { return null; }
}

export function clearChannelAttribution() { /* removeItem, try/catch */ }
```

**Provider + hook** `src/app/launch/hooks/channelAttribution.js`（挂 `src/app/launch/layout.js`，layout 跨子路由不 remount）：

```jsx
'use client';
// ChannelAttributionProvider（自给自足，不依赖 ChannelCapture 的 effect 先跑）：
//   1. 原始 id 来源 = URL 优先，storage 兜底：
//        const urlChn = useSearchParams().get('chn')        // 反应式；同时兼作 last-touch 写入触发
//        const rawId  = (urlChn 合法正整数) ? Number(urlChn) : readChannelAttribution()  // 后者含 TTL 过期清除
//        若 urlChn 合法 → 也 writeChannelAttribution(urlChn) 刷新 last-touch（幂等）
//   2. getChannelById(rawId) 链上校验（react-query 已按 (chainId,addr,fn,args) 缓存+60s staleTime，无需自建缓存）
//   3. 有效 → { channelId: BigInt(rawId), channelData: {id, addr, name} }
//      无效（零地址，确定不是渠道）→ channelId 0n, channelData null，并 clearChannelAttribution()
//      RPC 失败（read 抛错，无法判定）→ 暂 0n，保留存储，下次解析重试
//   4. 只在解析结果实际变化时 setChannelData（保持 channelData 引用稳定）
//   5. value 用 useMemo 包裹（见下方 ⚠️ 备忘）
export function useChannelAttribution() { /* returns { channelId, channelData } */ }
```

对外契约：`channelId` 统一为 `BigInt`（`0n` = 无渠道）；消费方彩票流按需 `Number(channelId)`（viem 对 `uint256` 接受 JS Number，现状彩票路径已证明，统一到 BigInt 属清理非修 bug）。

> **⚠️ context value 必须 memo 化**（review MAJOR，全仓 `useStableApi` 同源教训）：Provider 的 `value={{ channelId, channelData }}` 若每次 render 新建对象、或 `channelData` 每 render 重建，会让所有消费方重渲染，消费方把 `channelData` 放进依赖数组即触发 "Maximum update depth exceeded" 无限循环（`src/app/launch/hooks/useStableApi.js`；历史 my-tickets/my-cards 事故）。**做法**：`useMemo` 包 value（keyed on `channelId` + `channelData`），且仅当解析出的渠道真的变化时才 `setChannelData`。注意 `useStableApi` 是「函数委托」形状、**不适用**于纯值 Provider —— 这里用「memo 化 context value」而非 `useStableApi`。

> **首帧竞态修复**（review MAJOR）：早先设计把「读 URL」全交给 root 的 `ChannelCapture`，Provider 只读 storage。但直接深链 `/launch/...?chn=N` 时两层同一 commit 挂载，`localStorage.setItem` 不触发 React 重渲染，Provider 可能在 capture 写入前读到空 → 卡在 `0n` 直到下次导航。**上面 step 1 让 Provider 自己反应式读 URL** 即根除此耦合；`ChannelCapture` 退化为「只服务首页无-wagmi 落地」。

## 7. 购买页弱化展示

现有横幅（`card/page.js:507`、`channel.js:36`）是整条 `bg-bg-overlay` 背景条 + 图标 + 名称 + #id + 地址，偏重。**弱化为无背景极简 tag**，只在 `channelId > 0n` 时渲染：

```jsx
// 复用 lucide Megaphone，全 text-fg-muted，去背景 / 去地址
{channelId > 0n && channelData && (
    <span
        className="inline-flex items-center gap-1 text-xs text-fg-muted"
        title={`${channelData.name} #${channelData.id}`}   // 悬停看全名
    >
        <Megaphone size={12} className="shrink-0" />
        <span className="truncate max-w-[8rem]">{channelData.name}</span>
        <span className="font-mono">#{channelData.id.toString()}</span>
    </span>
)}
```

- 位置：购买卡标题右上角（`flex justify-between` 到标题行），或支付按钮上方一行 footnote。
- 自然流量（`channelId === 0n`）**完全不渲染**，零干扰。
- 两条流共用同一 tag 组件（建议抽 `src/app/launch/components/channelTag.jsx`）。

```
弱化后布局：
┌───────────────────────────┐
│ 购买刮刮卡        📣 test #1 │   ← text-fg-muted，无背景，悬停 title 全名
│                           │
│ [数量]  [支付]            │
└───────────────────────────┘
```

## 8. 渠道管理页：推广链接展示 + 复制

在 `src/app/launch/channel/components/myChannel.js` 的已注册区（`isRegistered` 分支，withdraw 按钮之后）新增「推广链接」区块，给渠道方 **3 条带参链接**，各带复制按钮：

| 场景 | 链接 |
|---|---|
| **首页（推荐分享）** | `${origin}?chn=<id>` |
| 彩票购买 | `${origin}/launch/lottery/buy-ticket?chn=<id>` |
| 刮刮卡购买 | `${origin}/launch/scratchcard/buy-card?chn=<id>` |

> 因归因层跨产品持久，首页链接即可覆盖全部购买场景；产品页链接供渠道方按推广场景精准引流。

**复制实现**（`navigator.clipboard` + 现有 `SetGlobalToastContext`，带降级）：

```jsx
const copy = async (url) => {
    try {
        if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
        else { /* 降级：临时 textarea + document.execCommand('copy') */ }
        setGlobalToast({ status: 'success', subTitle: t('toastSubject'), message: t('toastCopied') });
    } catch {
        setGlobalToast({ status: 'error', subTitle: t('toastSubject'), message: t('toastCopyFailed') });
    }
};
```

- `origin` 用 `window.location.origin`（客户端组件，`useEffect` 里取或渲染时守卫 `typeof window`）。
- 每行：只读输入框/文本 + 复制图标按钮（lucide `Copy` / 成功态 `Check`）。
- 可选增强：二维码（`qrcode` 生成 dataURL）便于线下扫码推广。

toast 形状遵循全仓约定 `{ status, subTitle, message }`；`useWrite` 成功才 toast 的 `if(tx)` 守门与本区块无关（复制不是写交易）。

## 9. 边界情况与取舍

- **无效/过期渠道链接触发 last-touch**：用户点了 `?chn=9999`（不存在的渠道），捕获会写入 9999，/launch 校验为零地址 → 判定「确非渠道」→ `channelId 0n` 且清除存储。**这一步是「防 revert」而非仅展示**：未 gate 成 0 的未知非零 id 打进合约会 `SalesChannelInvalid` revert（见 §5 ⚠️）。**取舍**：last-touch 语义下「最近一次触点是非渠道」归因为空是合理的；但会覆盖掉之前的有效渠道。渠道方不应分发无效链接。
- **RPC 瞬时失败**：校验 read 抛错、拿不到结果时**不清除**存储、暂返回 `0n`、下次解析重试，避免网络抖动误清有效归因（`0n` 意味着这笔不带渠道，不会 revert，安全）。
- **跨链渠道 id 不全局唯一**（review MINOR）：用户在 Base 带 `?chn=1` 进站、切到 Arbitrum 购买时，id `1` 会按 Arbitrum 的 SalesChannel 重新校验 —— 可能是**另一个渠道或零地址**。重新校验保证不 revert，但归因可能静默落到另一渠道。「不按 chain 分片」对推广语义整体合理，此为残留边缘，知悉即可。
- **localStorage 不可用**（隐私模式/禁用）：try/catch 静默降级为「仅当前 URL 有 `chn` 才归因」（Provider 自身反应式读 URL 即可支撑），等价于现状，不报错（复用仓内既有模式）。
- **静态导出 + `useSearchParams`**：**两处**消费方都必须在 `<Suspense>` 下 —— 根布局的 `<ChannelCapture/>`，以及 `/launch/layout.js` 里 Provider 用 `useSearchParams` 的部分（否则每个 /launch 页 build 时 bail out of prerender / 告警）。`card/page.js:48-52` 已有同类边界可参照。
- **归因与钱包解耦**：localStorage key 不按 account/chain 分片——渠道归因是「谁带我进来的」，与连接的钱包无关；这点与 `transactions.js` / `pendingDraws.js` 的按账户分片不同，刻意为之。
- **时间戳获取**：前端运行时正常使用 `Date.now()`（`pendingDraws.js:125` 亦然）；`Date.now()` 的限制仅存在于 workflow 脚本，与本方案无关。

## 10. 涉及文件清单

**新增**
- `src/app/lib/channelAttribution.js` — 存取纯函数（read/write/clear + TTL）
- `src/app/components/channelCapture.js` — 站点级捕获（root 级）
- `src/app/launch/hooks/channelAttribution.js` — Provider + `useChannelAttribution()`（含链上校验缓存）
- `src/app/launch/components/channelTag.jsx` — 弱化展示 tag（两条流共用）

**修改**
- `src/app/layout.js` — 挂 `<Suspense fallback={null}><ChannelCapture/></Suspense>`
- `src/app/launch/layout.js` — 挂 `<ChannelAttributionProvider>`；Provider 内用 `useSearchParams` 的部分需在 `<Suspense>` 下（见 §9）
- `src/app/launch/lottery/buy-ticket/components/channel.js` + `.../buy-ticket/page.js` + `.../components/issue.js` — 改吃 `useChannelAttribution()`，`channelId` 注入 `issueParam`（删 inline 解析）；旧横幅换成共用 `channelTag.jsx`（带 `data-testid="channel-tag"`）
- `src/app/launch/scratchcard/card/page.js` — 改吃 `useChannelAttribution()`，替换 inline `useSearchParams('chn')` 解析与旧横幅（`card/page.js:507`）为 `channelTag.jsx`
- `src/app/launch/channel/components/myChannel.js` — 新增推广链接 + 复制区块
- i18n messages（各语言）— 新增 `toastCopied` / `toastCopyFailed` / 推广链接区块与 channelTag 文案

> 已核对：全仓仅上述两处消费 `chn`/`channelId`。现有单测 `test/**/GreatLotto.test.jsx` 直接传 `channelId: 0`（Number）绕过 hook，不受 BigInt 统一影响。

## 11. 测试要点

**单测（Vitest + RTL）**
- `channelAttribution.js`：写入/读取/last-touch 覆盖/TTL 过期清除/非正整数忽略/localStorage 异常降级。
- `useChannelAttribution`：storage 命中 → 校验有效 → 返回 BigInt id；零地址 → 返回 `0n` 且清存储；RPC 失败 → 保留存储返回 `0n`。
- `ChannelTag`：`channelId===0n` 不渲染；`>0n` 渲染名称/#id 且悬停 title 全名。
- 含 JSX 的组件文件用 `.jsx`（仓约定：vitest 不解析 `.js` 里的 JSX）。

**E2E（Playwright）**
- 现有 `e2e/02-lottery-buy-no-draw.spec.js` / `e2e/07-scratch-buy-no-draw.spec.js` 已带 `?chn=` 进站；**新增用例**：带 `?chn=1` 进站 → 站内 `<Link>` 跳到另一产品页（URL 不带 chn）→ 购买 → 断言链上 `channelId` 仍为 1（覆盖「导航不丢参」核心目标）。
- **购买页渠道展示与归因对应**（用户明确要求）：
  - 带 `?chn=1` 进站后，两条购买页（彩票 `buy-ticket` + 刮刮卡 `buy-card`/`card`）的弱化 tag **渲染文本须与归因渠道一致** —— 断言 tag 存在且文本含 `#1` 与该渠道名（`getChannelById(1)` 返回的 name），即"页面显示的渠道 == 实际会归因的渠道"。给 tag 加 `data-testid="channel-tag"` 便于定位（参照 `channel-pending` / `18-scratch-display-values` 的渲染文本断言，纯展示 bug 只 readback 链上态会漏）。
  - **展示 ↔ 落链一致性**：同一用例内先断言 tag 文本 `#1`，再购买、readback 链上 `channelId===1`，确认"所见即所归"（防止 tag 显示 A 渠道、实际却按 B/0 归因的错位 bug）。
  - **自然流量无 tag**：不带 `?chn`（且 localStorage 无归因）进站 → 断言 `channel-tag` **不存在**（`channelId===0n` 时零渲染），购买后链上 `channelId===0`。
  - **导航后仍显示**：带 `?chn=1` 进站 → `<Link>` 跳另一产品页（URL 掉 chn）→ 断言该页 tag 仍显示 `#1`（展示随归因持久，非随 URL）。
- 断言渠道管理页推广链接文本包含 `?chn=<id>` 且复制按钮存在（纯展示 bug e2e 只 readback 链上态会漏，需断言渲染文本，参照 `18-scratch-display-values`）。
- **⚠️ 用例编写注意**（review MINOR，harness 已支持 `e2e/helpers/channel.js` 的 `channelIdOf`/`#${chnId}` readback）：
  - 「导航不丢参」用例必须**点真实 `<Link>`** 做客户端跳转，**不能用 `page.goto('/launch/...')`** —— 整页 reload 会保留 localStorage，即使客户端导航路径是坏的也会误判通过（goto 绕过了要测的 bug）。
  - 「自然流量 → `channelId===0`」用例开跑前必须**清 localStorage**（归因现持久 30 天）；且带 `?chn` 的用例会**留下持久状态**，复用 browser context 时会跨用例串味 —— 每个渠道用例用独立 context 或显式清 storage。

## 12. 未决 / 可选

- 二维码推广（`qrcode`）——线下场景增强，本方案先不做。
- 归因来源上报（source: url/stored）用于渠道方分析——可选埋点，非本期。
- 首页 `src/app/page.js` 是否也加一处轻量渠道提示（"你正通过渠道 X 访问"）——默认不加，保持首页干净。
