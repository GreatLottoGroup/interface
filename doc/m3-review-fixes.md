# M3 Review + 修复记录

> 完成日期：2026-05-22（与 M3 初稿同日）
> 关联：[m3-execution-notes.md](./m3-execution-notes.md)（实现记录）+ [scratchcard-integration-plan.md](./scratchcard-integration-plan.md)
> 性质：M3 初稿写完后做的一轮代码 review，13 个问题（3 critical + 4 major + 6 minor）全部修复。本文档归档定位、根因、修复手段，便于后续回查"为什么这样写"。

## 问题清单

| # | 严重度 | 问题 | 修复 |
|---|---|---|---|
| 1 | 🔴 critical | `payExecute` 双重解析 — ScratchCard 传 units 被当 human 值再 `parseAmount`，precheck 永远拦截。**M2 issue 页继承同 bug**。 | `usePayCoin` 加 `options.asUnits` 形参，issue / card 两页都传 `{asUnits:true}`；lottery 流程零改动 |
| 2 | 🔴 critical | `useDrawWatcher` poll effect deps 含不稳定 `pendingDraw` 闭包 → setInterval 每 render 重建 | refs 持有最新闭包 + 收窄 effect deps；entries 变化通过独立 one-shot effect 触发一次 classify |
| 3 | 🔴 critical | `useEntropyFee` 同样问题：refresh 每 render 重新创建 → effect 每 render 重跑 → fetch fee 每 render 一次 | refs 同治 |
| 4 | 🟠 major | Drawn 事件无 indexed seq，多 draw 同 tokenId 时归属错位 | watcher 改批量分类，按 seq 升序与 Drawn log 按发生顺序配对（不改合约） |
| 5 | 🟠 major | "callback failed but not yet claimed" 状态完全检测不到 | 新增 [IEntropyV2.json](../src/app/abi/IEntropyV2.json)；watcher Pass 2 调 `getRequestV2.callbackStatus`；新增 `failed-claimable` 状态（红框 + 立即 claim） |
| 6 | 🟠 major | mine 页 In-flight tab `formatBonus` 写死 18 decimals — 1 USDC 显示 0.000000000001 USDC | `persistPendingFromReceipt` 增 `coin: {payToken, decimals, name}` 快照；DrawProgress 用 `entry.decimals` per-entry 渲染 |
| 7 | 🟠 major | claim handler 检查 `if (tx)` 而非 `if (status === 'success')` — tx reverted 时仍把 entry 从 localStorage 删掉 | 全部改为 `if (tx && status === 'success')`，draw / buyAndDraw 的 persist 也加同样守卫 |
| 8 | 🟠 major | explore / mine 枚举无并发限速，N=200 时 Alchemy 免费档（25 cps）throttle | 新增 [lib/rpcChunk.js](../src/app/launch/scratchcard/lib/rpcChunk.js) `chunkedAll(items, concurrency=20, fn)` |
| 9 | 🟡 minor | 死引入：card 页 `Button`、mine 页 `ScratchCardNFTContractAddress` / `fmt`、watcher `evtRequested` | 全删 |
| 10 | 🟡 minor | `<ScratchOverlay />` 用 `blur(2px)` + `opacity(0.3)`，DOM 里仍能直接读金额 | 改全不透明 foil 渐变，`opacity:0` + `pointerEvents:none` 隐藏 children |
| 11 | 🟡 minor | `PendingDrawList` `formatBonus` 是 per-list 的，bonus 币种应 per-entry | 配合 #6，coinName / decimals 改 per-entry，删 `coinName` prop |
| 12 | 🟡 minor | "Loading pay token…" 用 warning 黄色样式 — 首屏闪警告色 | 拆 `buyDisabledHard`（黄）/ `buyLoadingSoft`（灰）两个 reason，分别对应不同样式 |
| 13 | 🟡 minor | `unknown` 状态显示"Try claim failed"按钮 — 现在有真正的 `failed-claimable` 状态 | 删该按钮，unknown 仅作过渡态 |

## 验证

- `pnpm test:run`：**114 / 114 通过** ✓（88 既有 + 20 pendingDraws + 6 新增 rpcChunk）
- `pnpm next build`：**通过** ✓
- 路由大小：`/scratchcard/card`（7.9 KB）、`/scratchcard/explore`（5.28 KB）、`/scratchcard/mine`（6.84 KB），三页相对初稿各 +~0.2 KB（来自 IEntropy ABI + chunkedAll + 修复细节）

## 文件清单

### 新增（review 配套）

- [src/app/launch/scratchcard/lib/rpcChunk.js](../src/app/launch/scratchcard/lib/rpcChunk.js) — `chunkedAll(items, concurrency, fn)`，有序 + 有界并发批处理
- [src/app/launch/scratchcard/lib/__tests__/rpcChunk.test.js](../src/app/launch/scratchcard/lib/__tests__/rpcChunk.test.js) — 6 个用例（顺序保留 / index 传递 / 并发上限 / 空入参 / 异常透传 / 0 → serial）
- [src/app/abi/IEntropyV2.json](../src/app/abi/IEntropyV2.json) — Pyth Entropy V2 最小 ABI（`getRequestV2` + `getDefaultProvider`）

### 修改（review 配套）

| 文件 | 改动 |
|---|---|
| [lib/drawReceipt.js](../src/app/launch/scratchcard/lib/drawReceipt.js) | 参数加 `coin: { payToken, decimals, name }` 快照 |
| [hooks/useDrawWatcher.js](../src/app/launch/scratchcard/hooks/useDrawWatcher.js) | refs 持有合约闭包 + Pyth callbackStatus 检测 + 批量分类（三 pass）|
| [hooks/useEntropyFee.js](../src/app/launch/scratchcard/hooks/useEntropyFee.js) | refs 持有 `getEntropyFee` |
| [lottery/issue/components/payCoin.js](../src/app/launch/lottery/issue/components/payCoin.js) | `payExecute` 加 `options.asUnits` 形参 |
| [scratchcard/issue/page.js](../src/app/launch/scratchcard/issue/page.js) | `payExecute(..., { asUnits: true })` |
| [scratchcard/card/page.js](../src/app/launch/scratchcard/card/page.js) | units 模式 + tx-status 守卫 + warning 拆分 + 删 dead imports |
| [scratchcard/mine/page.js](../src/app/launch/scratchcard/mine/page.js) | tx-status 守卫 + coin 快照 + chunkedAll + 删 dead imports |
| [scratchcard/explore/page.js](../src/app/launch/scratchcard/explore/page.js) | chunkedAll |
| [scratchcard/components/DrawProgress.jsx](../src/app/launch/scratchcard/components/DrawProgress.jsx) | `failed-claimable` 状态 + per-entry bonus 渲染 |
| [scratchcard/components/PendingDrawList.jsx](../src/app/launch/scratchcard/components/PendingDrawList.jsx) | 删 `coinName` prop（配合 per-entry 化）|
| [scratchcard/components/ScratchOverlay.jsx](../src/app/launch/scratchcard/components/ScratchOverlay.jsx) | 完全不透明 foil cover（`opacity:0` + `pointerEvents:none`）|

## 设计取舍

review 中三条把"修复"沉淀成了 [m3-execution-notes §设计决策](./m3-execution-notes.md#关键约束--设计决策) 的章节，避免下次再踩：

- **§g**：payment 金额单位约定 — lottery 用人类值 / scratchcard 用 units，opt-in `{asUnits:true}`
- **§h**：Drawn 事件无 indexed seq 的 frontend 解法 — 按 seq 升序与 log 顺序配对，依赖 Pyth callback 顺序保证
- **§i**：unstable hook closure 防御 — `useScratchCard` / `useScratchCardNFT` 返回的 fn 不稳定，下游 hook 必须用 `useRef`

跨仓陷阱也保存到 memory：[interface_scratchcard_gotchas.md](../../../../.claude/projects/-Users-tongren-Documents-github-GreatLottoGroup-ScratchCard/memory/interface_scratchcard_gotchas.md)。
