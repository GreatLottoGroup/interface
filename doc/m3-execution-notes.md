# M3 执行记录

> 完成日期：2026-05-22（初稿） · 2026-05-22（review + 修复定稿）
> 整体方案：[scratchcard-integration-plan.md](./scratchcard-integration-plan.md) §6 + §9.3
> 上一阶段：[m2-execution-notes.md](./m2-execution-notes.md)

## 完成项

### 1. interface — lib

- [src/app/launch/scratchcard/lib/pendingDraws.js](../src/app/launch/scratchcard/lib/pendingDraws.js)
  localStorage 持久化层。`buildKey(chainId, address)` 为每个 (链 × 账号) 维护独立桶 `scratchcard:pending:${chainId}:${address}`，避免切链 / 切钱包串数据。`addPendingDraw` 在同 `seq` 已存在时做 upsert（适配链上 reorg / 重复请求）。`classifyDrawState({exists, requestedAt}, timeout, now)` 是纯函数 3 态分类器（`pending` / `timed-out` / `resolved`）。**全部 20 个 vitest 用例覆盖**：[__tests__/pendingDraws.test.js](../src/app/launch/scratchcard/lib/__tests__/pendingDraws.test.js)。
- [src/app/launch/scratchcard/lib/drawReceipt.js](../src/app/launch/scratchcard/lib/drawReceipt.js)
  `decodeRequestedEvent({config, txHash})`：从 tx 收据中解码 `ScratchCardDrawRequested(seq, tokenId, owner, quantity)`，返回 `{seq, tokenId, quantity, blockNumber, txHash}`。`persistPendingFromReceipt({config, txHash, addPending, kind, paidFeeWei, coin: {payToken, decimals, name}, ...})`：上面 + `useDrawWatcher.addPending` 一站式封装；card 详情页 + mine 页统一入口。`coin` 快照在请求时随 entry 持久化，让 DrawProgress 用正确的 token decimals 渲染最终 bonus（M3 review #6）。
- [src/app/launch/scratchcard/lib/rpcChunk.js](../src/app/launch/scratchcard/lib/rpcChunk.js)
  `chunkedAll(items, concurrency, fn)` — 有序 + 有界并发的批处理。explore / mine 枚举 N 张 token 时把 fan-out 控制在 20 cps 以内，避免 Alchemy 免费档（25 cps）throttle。**6 个 vitest 用例覆盖**：[__tests__/rpcChunk.test.js](../src/app/launch/scratchcard/lib/__tests__/rpcChunk.test.js)。

### 2. interface — hooks

- [src/app/launch/scratchcard/hooks/useEntropyFee.js](../src/app/launch/scratchcard/hooks/useEntropyFee.js)
  缓存 `getEntropyFee()` 结果，自动每 10s refresh。返回 `{fee, withBuffer (×1.2), error, loading, updatedAt, refresh}`。两个值同时暴露：`fee` 给 UI 显示真实报价，`withBuffer` 给 tx `value`。同样用 `useRef` 持有不稳定的 `getEntropyFee` 闭包（M3 review #3）。
- [src/app/launch/scratchcard/hooks/useDrawWatcher.js](../src/app/launch/scratchcard/hooks/useDrawWatcher.js)
  pending draw 状态机的 React 封装。每 5s **批量分类**所有 entries（review #4 配套实现）。三 pass：

  **Pass 1**：对每个 entry 调 `pendingDraw(seq)`。
  - `exists==true && now <= requestedAt + entropyTimeout` → 暂分到 `stillExists` 桶
  - `exists==true && now > requestedAt + entropyTimeout` → `timed-out-claimable`
  - `exists==false` → `resolved` 桶

  **Pass 2**（M3 review #5）：对 `stillExists` 桶里的每个 entry，调 [Pyth IEntropyV2.getRequestV2(provider, seq)](../src/app/abi/IEntropyV2.json) 读 `callbackStatus`：
  - `CALLBACK_FAILED (3)` → `failed-claimable`（不必等 entropyTimeout，立即可点 claim）
  - 其它 → 维持 `pending` / `timed-out-claimable`

  **Pass 3**：对 `resolved` 桶批量拉 logs：
  - `ScratchCardDrawCallbackFailed` / `ScratchCardDrawTimedOut`：按 `sequenceNumber`（indexed）map → 直接对应 `failed-claimed` / `timed-out-claimed`
  - `ScratchCardDrawn`：按 `(tokenId, owner)`（都 indexed）拉所有日志，按 entry seq 升序与 log 顺序配对（M3 review #4：Pyth 按 seq 顺序触发回调 + 合约同步 emit Drawn → log order == seq order，攻克"同 tokenId 连发两笔"的归属歧义而无需改合约）。
  - 都没命中 → `unknown`（race window，下轮重试）

  状态值：`pending` / `failed-claimable` / `timed-out-claimable` / `drawn` / `failed-claimed` / `timed-out-claimed` / `unknown`。

  暴露 `{watched, addPending, forget, reload, entropyAddress, entropyProvider, timeoutS}`。pending entry 写入 localStorage 即时生效，跨页刷新自动恢复。

  **稳定性细节**（M3 review #2）：`useScratchCard()` 返回的 read 闭包每 render 都是新引用，直接放进 useEffect deps 会导致 setInterval 反复重建。watcher 内部用 `useRef` 持有 `pendingDraw` / `entropyTimeout` 的最新值，poll effect deps 收窄到 `[enabled, contract, chainId, address, pollMs, entropy*, timeoutS, config]`。`entries` 变化通过独立 one-shot effect 触发一次 classify，不再 setInterval 抖动。

### 3. interface — components

| 文件 | 作用 |
|---|---|
| [DrawProgress.jsx](../src/app/launch/scratchcard/components/DrawProgress.jsx) | 单条 draw 状态可视化。**7 个状态**（含 `failed-claimable`）各自配色 + body 文案 + 适配按钮（`Claim timeout refund` / `Claim failed refund` / `dismiss` / 跳浏览器查 tx）。bonus 用 `entry.decimals` / `entry.coinName` per-entry 渲染（review #6）。`useElapsed` 本地 1s 计时器显示等待时长。 |
| [PendingDrawList.jsx](../src/app/launch/scratchcard/components/PendingDrawList.jsx) | DrawProgress 列表薄壳。card 详情页按 tokenId 过滤后传入；mine 页"In-flight Draws" tab 全量传入。`coinName` prop 已删（per-entry 化后不需要）。 |
| [EntropyFeeHint.jsx](../src/app/launch/scratchcard/components/EntropyFeeHint.jsx) | 报价 / 缓冲后金额双行 + 「fee 不退还」说明 + refresh 按钮。 |
| [ScratchOverlay.jsx](../src/app/launch/scratchcard/components/ScratchOverlay.jsx) | MVP 视觉占位。**完全不透明**的 foil 渐变盖住 `children`（`opacity: 0` + `pointerEvents: none`），DOM 里读不到金额（review #10：原 `blur(2px)` 仍可读）。M4 替换为 Canvas + 鼠标 / 触屏轨迹擦除时，组件 props 不变。 |

### 4. interface — pages

#### [/launch/scratchcard/explore](../src/app/launch/scratchcard/explore/page.js) (5.17 KB)

- 全卡枚举：`totalSupplyOfCards()` + `tokenByIndexOfCards(i)` × N + `getCardOverviewBatch` 自动 chunk 32。
- 状态过滤（默认 Active，可切 Paused / Stopped / All）+ 币种下拉（仅当卡库出现的 ScratchCardPayCoins 才进选项）+ 排序（newest / price ↑↓ / top prize / win rate）+ grid / list 视图切换。
- 卡片用 `<CardArtwork />` + `<CardStatusBadge />`，点击进 `/card/?tokenId=N`。
- 当 catalog 增长到几百张时建议改用 `ScratchCardCreated` 事件 indexed creator topic 拉历史；MVP 直接全量 RPC 够用。

#### [/launch/scratchcard/card?tokenId=N](../src/app/launch/scratchcard/card/page.js) (7.81 KB)

- query string 路由（与 manage/detail 一致，规避 `output: 'export'` 不支持动态 param）。
- 上半两栏：左卡面，右购买面板。购买面板：
  - 数量 stepper（1..min(remaining, MaxDrawQuantity=10)）
  - 自动绑卡 payToken（不让买家选币 — 这由发行人在 issue 时锁定），自动拉 balance / allowance；走 `usePayCoin.payExecute` 复用 lottery 的 allowance / permit 双路径。
  - 三个 CTA：**Buy & Draw**（推荐，调 `buyAndDrawWithSign` / `buyAndDraw`，立即开奖）、**Buy only**（`buyScratchCard` / `WithSign`）、**Draw N held**（持有未开奖时，调 `draw(tokenId, qty)`）。
  - `<EntropyFeeHint />` 只在 fee 变更时刷新。
- Stats 区：`creator`（带 explorer 链接）/ `createdAt` UTC / sold / remaining / pending / prize pool / **Live RTP**（`Σ(prize × awardRemaining[i]) / (price × remainingCards)`）。
- `<ProbabilityTable mode='buyer-detail' />` 显示 initial vs live 概率对照（live > initial 显绿，< 显黄）。
- 底部"Your in-flight draws"：用 `useDrawWatcher` 过滤当前 tokenId 的 entries，inline `<PendingDrawList />`。在本页提交的 draw / buyAndDraw 通过 `persistPendingFromReceipt` 解码 receipt 并写 localStorage，watcher 即时拉起轮询。

#### [/launch/scratchcard/mine](../src/app/launch/scratchcard/mine/page.js) (6.64 KB)

四个 tab：
1. **My Cards**：`balanceOfCards(addr)` + `tokenOfOwnerByIndexOfCards` × N，去重后按 cardTokenId 聚合（balanceOf 显示数量）。每组一个"Draw N"按钮 + 跳详情页链接。
2. **My Tickets**：`balanceOfTickets(addr)` + `tokenOfOwnerByIndexOfTickets` × N + `getTicket(id)`。filter 切「All / Winning only」。每张票套 `<ScratchOverlay />` 揭奖（MVP 按钮触发，M4 改 Canvas 动效）。
3. **In-flight Draws**：watcher 全量列表，绑定 claimTimedOutDraw / claimFailedDraw / forget 三个回调到 `<PendingDrawList showEmpty />`。
4. **Pending Payouts**：`pendingPayoutOf(user, false/true)` + `pendingPayoutCoinOf(user, false/true)`，金额 > 0 才出卡片。每条卡片有「Claim」按钮调 `claimPayout(isEth)`。空 tab 直接提示"EOA 几乎永远不会进这里"。

### 5. interface — hooks/contracts + lottery payCoin 微改

- [hooks/contracts/ScratchCard.js](../src/app/launch/hooks/contracts/ScratchCard.js)：补 `buyAndDrawWithSign(buyParam, totalCost, opts)`。M2 时只接了 `buyAndDraw` 非 permit 路径，M3 购买面板需要 permit 一笔到位。其余签名与 v、r、s 处理跟 `buyScratchCardWithSign` 对齐。
- [lottery/issue/components/payCoin.js](../src/app/launch/lottery/issue/components/payCoin.js)：`payExecute` 加可选 `options.asUnits` 形参（M3 review #1 配套）。默认仍按 lottery 的人类值约定（`parseAmount` 转 units），ScratchCard 调用方传 `{ asUnits: true }` 跳过二次解析。lottery 流程零改动。

### 6. 新增 ABI 片段

- [src/app/abi/IEntropyV2.json](../src/app/abi/IEntropyV2.json)：Pyth Entropy V2 的最小 ABI，仅含 `getRequestV2(provider, seq)` 和 `getDefaultProvider()`。`useDrawWatcher` Pass 2 用它读 `Request.callbackStatus` 检测 CALLBACK_FAILED 状态（M3 review #5 配套）。

### 7. 测试 / 验证（review + 修复后定稿）

- `pnpm test:run`：**114 / 114 通过** ✓（88 既有 + 20 pendingDraws + 6 rpcChunk）
- `pnpm next build`：**通过** ✓
  - `/scratchcard/card`（7.9 KB）、`/scratchcard/explore`（5.28 KB → 替换 stub）、`/scratchcard/mine`（6.84 KB → 替换 stub）
  - 三页相对初稿各 +~0.2 KB，开销来自 IEntropy ABI + chunkedAll + 修复细节

## 关键约束 / 设计决策

### a. 动态路由仍走 query string

承袭 M2 决议（`output: 'export'` 不支持运行时 dynamic params）。所有新页都用 `?tokenId=N`：
- `/launch/scratchcard/card/?tokenId=N`
- 与既有 `/launch/scratchcard/manage/detail/?tokenId=N` 一致

### b. 开奖事件解析单点封装

`persistPendingFromReceipt` 在 [lib/drawReceipt.js](../src/app/launch/scratchcard/lib/drawReceipt.js)，card 详情页 + mine 页两处调用都走这一个入口。后续如果再加新的 draw 入口，复用同一个函数 + 改 `kind` 字符串即可。

### c. `useDrawWatcher` 不订阅 viem watchEvent

刻意用 `setInterval(5s) + getLogs` 而不是 `useWatchContractEvent` / `watchContractEvent`。原因：
- viem watchContractEvent 在静态导出 SPA 模式下连接不稳定（特别是 Alchemy filter 端 GC 后会黑掉）
- 5s 轮询对用户感知足够（Pyth callback 典型 10–30s）
- `getLogs` 用 `fromBlock = 请求 tx 的 blockNumber`，范围有限不会拉全链

### d. fee buffer 位置

`useScratchCard` 内 `feeWithBuffer(fee)` 已在 M2 加 1.2× 集成。M3 进一步用 `useEntropyFee` 把这个值缓存出来供 UI 显示，调用 `sc.draw / buyAndDraw` 时把 `{fee, feeBudget: withBuffer}` 一并下传，hook 内部不再重复算缓冲。

### e. payCoin 不让买家选

issue 时发行人锁定 payToken，写在 `Card.payToken` 上。card 详情页 useEffect 监听 `card.payToken` 变化，自动绑定到 `usePayCoin` 的 state。买家只需要 approve / sign 该 token，不需要也不能换币。

### f. localStorage 持久化的存活范围

key = `scratchcard:pending:${chainId}:${address.toLowerCase()}` —— 切换链 / 切换钱包账号都会自动隔离。删除 entry 的时机：
- `forget(seq)` 用户主动 dismiss（drawn / 已 claimed 终态）
- `claimTimedOutDraw` / `claimFailedDraw` **tx confirmed success** 后自动 forget（M3 review #7：之前只看 `if (tx)` 会在 reverted 时也丢掉 entry）
- 不主动按时间清理 —— 终态条目展示 dismiss 按钮，用户决定何时清

### g. payment 金额单位约定（与 lottery 不同）

ScratchCard 的 `card.price` 在 issue 时就以 **token units**（含 decimals）写入 `Card.price`，所以前端 `totalCost = card.price * qty` 已经是 units。

Lottery 用 `quoteTicket` 返回的是 **人类值**，靠 `parseAmount` 转 units。

`payExecute` 默认按 lottery 约定二次解析；ScratchCard 路径必须传 `{ asUnits: true }` 跳过这步。否则会让 `payExecute` 内的 balance / allowance precheck 把 X USDC 当 X·10^6 USDC 比较，几乎所有真实购买都会被前置拦截"balance is not enough"（M3 review #1，inherits from M2 issue 页 — 一并修了）。

### h. Drawn 事件无 indexed seq 的归属难题（无需改合约的 frontend 解法）

合约 `ScratchCardDrawn(tokenId, owner, quantity, bonus)` 没把 `sequenceNumber` 加 indexed。多笔同 tokenId 同 owner 的 draw 连续 resolved 时，单条 entry 的"取最近一条 Drawn"会归属错位。

watcher 改成**批量分类**：把所有 resolved 桶里的 entries 按 seq 升序排，与 `(tokenId, owner)` 拉到的 Drawn 日志按其自然顺序配对。Pyth Provider 按 seq 顺序触发回调，合约同步 emit Drawn → log 顺序 == seq 顺序，攻克歧义无需合约层加 indexed（M3 review #4）。

### i. unstable hook closure 防御

`useScratchCard()` / `useScratchCardNFT()` 内部所有 read fn 都是每 render 重新创建（无 useCallback）。**任何用这些 fn 作为 useEffect dep 的下游 hook 都会 setInterval/effect 抖动**。M3 hooks（`useDrawWatcher` / `useEntropyFee`）改用 `useRef` 持有最新闭包 + 收窄 effect deps（M3 review #2、#3）。后续在这两个合约 hook 之上写新 hook 时同样要小心。

## Review + 修复（2026-05-22 同日定稿）

初稿写完后做了一轮代码 review，发现 13 个问题（3 critical + 4 major + 6 minor），全部已修。详细：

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

修复后：vitest 114 / 114（+6 rpcChunk）；next build 通过；三个新页面各 +~0.2 KB。

新增文件清单（review 配套）：
- [src/app/launch/scratchcard/lib/rpcChunk.js](../src/app/launch/scratchcard/lib/rpcChunk.js) + 测试
- [src/app/abi/IEntropyV2.json](../src/app/abi/IEntropyV2.json)

修改文件清单（review 配套）：
- `lib/drawReceipt.js`：参数加 `coin` 快照
- `hooks/useDrawWatcher.js`：refs + Pyth callbackStatus + 批量分类
- `hooks/useEntropyFee.js`：refs
- `lottery/issue/components/payCoin.js`：`payExecute` 加 `options.asUnits`
- `scratchcard/issue/page.js`：`payExecute` 调用加 `{asUnits:true}`
- `scratchcard/card/page.js`：units 模式 + tx-status 守卫 + warning 拆分 + dead imports
- `scratchcard/mine/page.js`：tx-status 守卫 + coin 快照 + 同 chunkedAll
- `scratchcard/explore/page.js`：chunkedAll
- `scratchcard/components/DrawProgress.jsx`：`failed-claimable` 状态 + per-entry bonus
- `scratchcard/components/PendingDrawList.jsx`：删 `coinName` prop
- `scratchcard/components/ScratchOverlay.jsx`：完全不透明 foil cover

## 待办（不在 M3 范围）

- [ ] interface 仓库 commit（M1 + M2 + M3 全部改动 + transactionBar.js bugfix）
- [ ] ScratchCard 仓库 push origin/main
- [ ] 部署到 Base Sepolia / Arbitrum Sepolia 并 verify
- [ ] 回填 4 个新链桶 [address.json](../src/app/launch/address.json)
- [ ] M4 抛光：
  - `<ScratchOverlay />` 替换为 Canvas + 鼠标 / 触屏轨迹擦除
  - 卡面装饰元素扩充（更多视觉词典 / 配色 / 季节性主题）
  - i18n 7 语翻译收口
  - 落地页 [page.js](../src/app/page.js) 双产品并列介绍（hero 双 CTA / features 板块）
  - 全量 e2e 走查（按 m2-execution-notes 浏览器手动走查清单）

## M3 浏览器走查清单（部署 + 回填地址后）

- [ ] `/launch/scratchcard/explore` 列表渲染、状态/币种/排序筛选可用、grid↔list 切换、点击进入详情
- [ ] `/launch/scratchcard/card/?tokenId=N` 卡面 + 操作面板渲染，stats / probability table / Live RTP 数值合理
- [ ] **Buy only** 路径：tx 上链后 mine 页"My Cards" tab 出现该卡，balance 正确
- [ ] **Buy & Draw** 路径：tx 上链 → "Your in-flight draws" 出现 pending 行 → MockEntropy 回调后翻成 drawn 行 + bonus 数字
- [ ] **Draw existing**：mine 页或卡详情页"Draw N held"按钮提交 → 同样的 pending → drawn 流程
- [ ] 关闭浏览器再打开，pending 列表自动恢复，watcher 继续轮询
- [ ] 强制超时（治理 setEntropyTimeout 调到 60s）→ pending 行变 timed-out-claimable → 点 Claim refund
- [ ] 强制失败（治理 setCallbackGasLimit 调到极小值触发 OOG）→ pendingDraw.exists 仍为 true 但 entropy callbackStatus=FAILED；watcher 自动把行翻成 `failed-claimable`（红框）→ 点 Claim failed refund
- [ ] pendingPayouts 兜底：用拒收 GLETH 的合约钱包触发 `_pendingPayouts` 记账，mine 页"Pending Payouts" tab 出现条目，点 Claim
- [ ] explore 默认筛选只显示 Active；切 Paused / Stopped 后能看到对应卡
- [ ] 移动端 / 钱包链切换 / 多钱包账号 → localStorage key 不串

## 给下个会话（M4）的启动指引

### 已经写好的实现细节（M4 别重复造）

- **`<ScratchOverlay />` 接口**已稳定（`children` + `onReveal`），只换内部 Canvas 实现即可，调用方（mine 页 ticket 揭奖、card 详情页揭奖区）不动。
- **CardArtwork 视觉词典**：[lib/cardArt.js](../src/app/launch/scratchcard/lib/cardArt.js) 中 `paletteFromSeed` / `motifsFromSeed` 都是纯函数，扩充配色 / motif 字典直接加 entries。
- **i18n 入口**：[src/app/messages](../src/app/messages) 各语言 `*.json`，scratchcard 相关 key 已在 M2 / M3 用上 `t('...')` 处插桩位置（grep 一下能找全）。
- **落地页编辑**：[src/app/page.js](../src/app/page.js) 是当前彩票营销 7 屏，按 §11 D3 在 hero / features / flow / tokenomics 板块分别加双产品分支即可，不要另起独立 scratchcard 板块。
