# 刮刮卡开奖流程重设计方案（购买页收敛 + my-cards 合并）

- 日期：2026-07-10
- 范围仓库：`interface`（前端 DApp）
- 改造对象：`src/app/launch/scratchcard/`（card 详情购买页、my-cards、my-tickets、layout 导航）
- 结论先行：**纯前端改造**。所有数据源、写入口、ABI 均已具备（`draw` / `buyAndDraw` / `balanceOfCards` / `balanceOfTickets` / `getTicket` / `getNftSVG` / `useDrawWatcher` / `useDrawActions`），**不改合约、不改 ABI、不跨仓**。
- 直接先例：彩票「我的彩票」重设计（[lottery-my-tickets-redesign.md](./lottery-my-tickets-redesign.md)，2026-07-08），本方案沿用其状态徽章 / NFT 展示 / watcher 自动刷新等模式，但因刮刮卡是 **ERC6909 三实体模型**（Card / 在途开奖 seq / Ticket），三态映射方式不同（见 §4）。

---

## 1. 背景与目标

### 现状
- 购买页 **`card/page.js`** 承载了过多职责：买（`buyScratchCard`）、买并开（`buyAndDraw`）、**开手上已持有的卡**（`onDrawExisting`），还渲染 **在途开奖进度 + 手动 reveal / retry 恢复**（`PendingDrawList`）。
- **`my-cards/page.js`** 展示持有的卡，并提供一个「一键开 min(balance,10) 张」的按钮——直接发交易，**没有张数选择、没有刮开手势**。
- **`my-tickets/page.js`** 展示已铸出的 Ticket，用 `ScratchOverlay`（Canvas 刮层）**盖住奖金**，用户刮开才显示中奖金额。
- 导航 `layout.js` 有 `my-cards` 与 `my-tickets` 两个并列 tab。

### 目标（对应用户 6 点需求）
1. **购买页只负责买**：`card` 详情页只保留「购买」与「购买后立即开奖（buyAndDraw）」，**移除**「开已持有的卡」按钮与在途进度 / 恢复 UI（这些迁到 my-cards）。
2. **单独购买的卡在 my-cards 开奖**，流程参考彩票。
3. **开奖张数选择 + 刮开手势前置**：持有同一张卡多份时，开奖前先选张数（可全开 / 手输，**上限 10**）；选定后出现刮刮卡前端效果（复用现 my-tickets 的 `ScratchOverlay`），**用户刮开后才正式发起开奖交易**。
4. **my-cards 与 my-tickets 合并为单个 my-cards**：仿彩票，筛选为 **待开奖(waiting) / 开奖中(Drawing) / 已开奖(Drawn)**，**不要 ALL**；waiting 承载待开奖的卡，Drawn 承载开奖完的 ticket。
5. **开奖后展示 NFT**：Drawn 态直接渲染 Ticket 的链上 NFT（`getNftSVG`），**不再用刮开效果**盖住结果。
6. 规划方案沉淀为本 md。

### 追加需求（2026-07-10 用户确认）
7. **决策锁定**：`buyAndDraw` **不加**刮开手势（D1）；一次开 N 张用**单个**刮开手势触发整批 `draw(tokenId,N)`（D2）。
8. **所有 NFT 均可点开放大**：waiting 的 Card 缩略图、DrawGate 里的卡面、Drawn 的 Ticket NFT——全部用带灯箱的 `NftSvgImage`（点击弹窗放大，`CardSvgImage` 已是其包装）。
9. **动作驱动自动切 tab（关键交互）**：
   - 单独购买（buy only）成功 → 跳 `my-cards?tab=waiting`。
   - 购买并开奖（buyAndDraw）成功 → 跳 `my-cards?tab=drawing`。
   - 在 waiting 刮开发起 `draw` 成功 → 自动切到 **drawing** tab。
   - 某在途开奖回调完成（watcher 翻 `drawn`）→ **若用户仍停留在 drawing tab 且已无其他在途 seq**，自动切到 **drawn** tab（让用户直接看到 NFT 结果）；否则仅更新计数与列表、不抢占 filter（F6 护栏，见 §6.4）。
10. **更新相关 e2e**（见 §10.2）。

### 非目标（Non-goals）
- 不改任何 Solidity 合约 / 合约 ABI（`feature/slim-ticket-storage` 分支的 ticket 精简与本方案兼容，见 §2.4）。
- 不改发行侧 `mint-card` / `manage-cards`。
- 不改 `buy-card`（浏览目录页，`ScratchCardExplore`）的列表逻辑，仅其卡片仍跳 `card` 详情。
- 不重写 `useDrawWatcher` / `useDrawActions` / `useEntropyFee` / `ScratchOverlay` / `rpcChunk` —— 全部复用，仅调用点迁移。

---

## 2. 现状盘点（改造依据）

### 2.1 三个实体（关键差异：与彩票不同）
彩票是「1 张 NFT 有 `drawState` 状态机（None→Requested→Drawn）」，一条列表推导三态即可。刮刮卡是三个**不同实体**：

| 态 | 实体 | 数据源 | 说明 |
|----|------|--------|------|
| **待开奖 waiting** | **Card**（ERC6909，可持有多份） | `nft.balanceOfCards(owner)` + `tokenOfOwnerByIndexOfCards` → 去重按 tokenId 分组 → `balanceOf(owner, tokenId) > 0` | 现 my-cards 已有此管线 |
| **开奖中 Drawing** | **在途开奖请求（sequenceNumber）** | `useDrawWatcher` 的 `watched`（localStorage `scratchcard:pending:` 桶 + 5s 轮询分类） | 现 card/my-cards 用 `PendingDrawList` 渲染 |
| **已开奖 Drawn** | **Ticket**（ERC6909，逐张铸出） | `nft.balanceOfTickets(owner)` + `tokenOfOwnerByIndexOfTickets` → `getTicket` | 现 my-tickets 已有此管线 |

> **重要**：开奖请求阶段合约就 `burnCardForDraw` **销毁了 Card**（预扣槽位）。因此「一张卡被开」= 该 Card 余额减少（离开 waiting）→ 进入 Drawing（watcher）→ 回调铸出 Ticket（进入 Drawn）。三条列表**天然不相交**，无需像彩票那样做单列表状态推导——只需按当前 filter 渲染对应数据源（见 §4）。

### 2.2 现有页面职责
- [card/page.js](../src/app/launch/scratchcard/card/page.js)：`ScratchCardDetail`。买 / 买并开 / 开持有卡（`onDrawExisting`）/ 本卡在途进度 `PendingDrawList` + `onReveal` / `onRetry`。`buyAndDraw` 成功后 `persistPendingFromReceipt` 写 watcher 并 `router.push('/launch/scratchcard/my-cards')`。
- [my-cards/page.js](../src/app/launch/scratchcard/my-cards/page.js)：`ScratchCardMyCard`。顶部渲染全账户在途 `PendingDrawList`（`watcher.watched`）+ `onReveal` / `onRetry`；下方 `MyCards` 列持有卡，每张一个「开 N 张」按钮（`onDraw` 直接 `sc.draw(tokenId, min(balance,10))`，**无张数选择、无刮层**）。
- [my-tickets/page.js](../src/app/launch/scratchcard/my-tickets/page.js)：`ScratchCardMyTicket`。顶部 `PendingPayouts`（`scPool.pendingPayoutOf` / `claimPayout`）+ 下方 `MyTickets`（`getTicket` 列表，`ScratchOverlay` 盖奖金，filter 仅 all/winning）。

### 2.3 可复用件（已存在，改调用点即可）
- **`ScratchOverlay`**（[components/ScratchOverlay.jsx](../src/app/launch/scratchcard/components/ScratchOverlay.jsx)）：Canvas 刮层，刮除 ≥55% 后 `onReveal` 触发一次。**本方案把它从「揭示已开奖金额」迁移到「开奖前的触发手势」**——刮开即调 `onReveal → 发起 draw 交易`。组件 API 不变。
- **`DrawProgress` / `PendingDrawList`**（[components/](../src/app/launch/scratchcard/components/)）：在途 seq 的状态机可视化（requested/recoverable/drawn/unknown）+ reveal / retry / forget。Drawing 态直接复用。
- **`useDrawWatcher`**（[scratchcard/hooks/useDrawWatcher.js](../src/app/launch/scratchcard/hooks/useDrawWatcher.js) → 共享 [hooks/useDrawWatcher.js](../src/app/launch/hooks/useDrawWatcher.js)）：`watched` 每项含 `{ seq, tokenId, quantity, status, result, requestedAt, ... }`，5s 轮询分类，回调完成翻 `drawn`。
- **`useDrawActions`** / **`useEntropyFee`** / **`persistPendingFromReceipt`**（[lib/drawReceipt](../src/app/launch/lib/drawReceipt.js)）：reveal/retry 封装、entropy fee 读取、从回执解 `ScratchCardDrawRequested` 落 pending。全部复用。
- **`NftSvgImage`**（[components/NftSvgImage.jsx](../src/app/launch/components/NftSvgImage.jsx)）：产品无关的链上 SVG + 点击放大灯箱。Drawn 态 Ticket NFT 用它（与彩票 `TicketCard` 一致）。
- **`CardSvgImage`**（[components/CardSvgImage.jsx](../src/app/launch/scratchcard/components/CardSvgImage.jsx)）：Card 的 SVG 缩略图，waiting 态复用。
- **`chunkedAll`**（[lib/rpcChunk.js](../src/app/launch/scratchcard/lib/rpcChunk.js)）：并发上限 20 的批量读（SVG 批量拉取）。
- **`DrawStateBadge`** / **`SetGlobalToastContext`** / **`WriteBtn`** / **`Card`**：现成。

### 2.4 陷阱 / 约定（改造必须遵守）
- **`getTicket` 返回 `[ticket, card]`**（slim-ticket-storage 后 Ticket 不再内嵌 Card 副本，`card` 由 `cardTokenId` 现取）；hook 已展平为 `{ ...ticket, card }`（[ScratchCardNFT.js:68](../src/app/launch/hooks/contracts/ScratchCardNFT.js#L68)）。消费方读 `entry.card` / `entry.bonus` / `entry.tokenId` 形状不变。**Drawn 态首选展示 NFT SVG（自包含链上数据），`card` 仅用于币种/名称等文字，规避对 Card 存活的依赖。**
- **`ticket.bonus` 是「整枚张数」不是 wei**：显示需先 `× 10**decimals` 再 `formatAmount`（见现 my-tickets 的 `fmt`）；**切勿**直接 `formatAmount(bonus, dec)`（会出 `0.000…001` 尘埃）。这是 scratchcard 特有约定，与彩票 wei 相反。
- **金额单位**：`card.price` / `awards` 是整枚（`formatWholeToken` 或先放大）；`prizePool` / `pendingPayoutOf` 是 wei（`formatAmount(x,18)`）。
- **开奖上限**：`MaxDrawQuantity = 10`（对齐合约 `MAX_DRAW_QUANTITY`），`MaxBuyQuantity = 100`（[globalVars.js:31](../src/app/launch/hooks/globalVars.js#L31)）。
- **合约 hook 必须过 `useStableApi`**（否则整对象进依赖数组 → my-cards/my-tickets「Maximum update depth exceeded」死循环）；本方案新拆的组件从 props 拿 hook 实例，不新建 hook 引用。
- **payout / prizePool 在独立 `ScratchCardPrizePool` 合约**（`useScratchCardPrizePool`），不在 ScratchCard。
- **缓存**：合约读走 60s 共享缓存；外部 Pyth 回调翻 `drawn` 后**必须 `invalidateContractReads` 再 refresh**，否则 Card 余额 / ticket 列表读到旧值（见 §7）。

---

## 3. 目标信息架构与导航

### 3.1 导航（`layout.js`）
`subNav` 去掉 `my-tickets`，`my-cards` 升级为「我的刮刮卡」聚合页：

```
buy-card  |  my-cards  |  mint-card▲  |  manage-cards▲      （▲=投资/发行侧，mobileHidden）
```

- 移除 `{ key: 'myTickets', name: 'my-tickets', ... }`。
- `my-cards` 语义从「我持有的卡」扩为「我的刮刮卡（待开奖 / 开奖中 / 已开奖）」，i18n `Nav.myCards` 文案相应调整（见 §9）。

### 3.2 旧路由处理
- `/launch/scratchcard/my-tickets` 保留一个**重定向 stub**（`useEffect` 里 `router.replace('/launch/scratchcard/my-cards?tab=drawn')`），保护书签 / 站内旧链接；静态导出下 stub 页即可，无需服务端 redirect。
- （可选）my-tickets 目录仅留 `page.js` stub，其余组件删除或迁入 my-cards。

### 3.3 动作 → 自动切 tab 矩阵（需求 9）
| 动作 | 目标 | 实现 |
|------|------|------|
| 单独购买成功 | `my-cards?tab=waiting` | `card` 页 `router.push('/launch/scratchcard/my-cards?tab=waiting')` |
| 购买并开奖成功 | `my-cards?tab=drawing` | `card` 页 `router.push('.../my-cards?tab=drawing')`（在途已落 localStorage 桶） |
| waiting 刮开发起 draw 成功 | 切到 `drawing` tab（同页内） | `CardHub` 内 `setFilter('drawing')`（无需路由跳转，同页切 filter） |
| 在途回调完成（翻 drawn） | **有条件**切到 `drawn` tab（同页内） | `drawnKey` effect：重拉 drawn；仅当 `filterRef==='drawing'` 且无其他在途 seq 时 `setFilter('drawn')`（F6/F10，见 §6.4） |

- `CardHub` 挂载时读 `?tab=` 初始化 filter（默认 `waiting`）；同页内切 tab 用 `setFilter`（避免静态导出下的整页跳转）。

---

## 4. 三态过滤模型（与彩票的差异点）

**不做单列表状态推导**（刮刮卡三实体天然分离，§2.1）。filter 值直接选择渲染哪个数据源：

```
filter ∈ { 'waiting', 'drawing', 'drawn' }        // 无 'all'，默认 'waiting'
  waiting  → 持有的 Card 分组（balance>0）         // 数据源 A
  drawing  → watcher.watched 中「未 drawn」的在途 seq // 数据源 B（status ∈ requested/recoverable/unknown）
  drawn    → Ticket 列表（getTicket）               // 数据源 C
```

- **计数徽章**：三个 filter 各显数量（`waiting`=卡分组数、`drawing`=在途 seq 数、`drawn`=ticket 数），仿彩票 tab。
- **`?tab=` 深链**：读 `useSearchParams` 初始化 filter（买并开跳转带 `drawing`，旧 my-tickets 重定向带 `drawn`）。
- **三个数据源可并行加载**，也可按当前 filter 懒加载（推荐：waiting + drawing 常驻轻量读，drawn 列表 + SVG 较重，切到 drawn tab 再拉，降低首屏 RPC）。

> 状态一致性护栏（借鉴彩票 `ticketStatus.js` 的双源防抖，但简化）：开奖交易发出后 Card 余额读可能滞后（60s 缓存），此时被开的份额可能短暂仍显示在 waiting。**处理**：`onDraw` 成功后立即 `invalidateContractReads()` + `refresh()`，并对已进入 `watcher` 的 tokenId 做乐观扣减（waiting 分组的 `balance` 减去本次 draw 的 `quantity`，见 §6.3）。

---

## 5. 购买页收敛（`card/page.js`，对应需求 1）

**保留**：`buyScratchCard` / `buyScratchCardWithSign`、`buyAndDraw` / `buyAndDrawWithSign`、pay coin 选择、张数（买上限 100 / 买并开上限 10）、`drawImmediately` 勾选、`EntropyFeeHint`、概率表 / 统计。

**移除**（迁到 my-cards）：
- 「开已持有的卡」按钮 `onDrawExisting` 及其分支。
- 本卡在途进度块 `pendingForThisCard` + `<PendingDrawList>` + `onReveal` / `onRetry` + `recoverBusy`。
- 因此可移除 `useDrawWatcher` / `useDrawActions` / `getTransactionReceipt` / `decodeEventLog`(RequestRetried) 相关 import 与 handler。

**`buyAndDraw` 在途落库如何不依赖本页 watcher**：
- 现状 `persistPendingFromReceipt({ addPending: watcher.addPending, ... })` 依赖本页 watcher 实例。
- 改为直接调用共享 lib 的 `addPending`（[lib/pendingDraws](../src/app/launch/lib/pendingDraws.js)）：`persistPendingFromReceipt` 的 `addPending` 传入一个绑定了 `(STORAGE_PREFIX, chainId, address)` 的轻函数，只**写 localStorage**（不需要 hook 的 setState）。
- 目标页 my-cards 的 `useDrawWatcher` 挂载时 `readPending` 读同一 `scratchcard:pending:` 桶 → Drawing tab 自动显示该在途开奖。
- 这样购买页**不渲染任何开奖进度 UI**，满足「购买页不承载开奖流程」，同时保留「买并开」的落库 → 交接给 my-cards。
- **null 返回兜底（F12）**：`persistPendingFromReceipt` 在回执解码失败时返回 `null`。买并开成功但 persist 返回 null 时，**不要**直接报「成功」跳 `?tab=drawing`（drawing tab 会空），改为软提示「开奖已提交，进度追踪可能延迟」并跳 `?tab=drawn`（drawn 读链上票，回调落地后自然出现）。正常路径行为不变。

**保留但降级**：`heldBalance > 0n` 时的提示条改为纯文案 +「去 my-cards 开奖」链接（去掉页内开奖动作）。

> **D1 已锁：`buyAndDraw` 不加刮开手势**——它是「买并开」快车道（一笔交易完成买+请求开奖），刮开仪式集中在 my-cards 的「开已持有卡」体验里。买成功跳 `waiting`、买并开成功跳 `drawing`（§3.3 矩阵）。

---

## 6. my-cards 合并页设计（对应需求 2/3/4/5）

### 6.1 组件拆分（仿彩票 `tickets.jsx` + `TicketCard.jsx`）
```
my-cards/page.js                         // 薄壳：连接守卫 → <CardHub/>
my-cards/components/CardHub.jsx          // 编排：三数据源 + filter + watcher + actions + 顶部 PendingPayouts
my-cards/components/WaitingCardCard.jsx  // waiting：Card 缩略图 + 持有数 + 「开奖」入口
my-cards/components/DrawGate.jsx         // 张数选择 + ScratchOverlay 手势 → 触发 draw（模态或就地展开）
my-cards/components/DrawnTicketCard.jsx  // drawn：Ticket NFT（NftSvgImage）+ 中奖/空奖标签（无刮层）
// drawing 态直接复用 PendingDrawList / DrawProgress
my-cards/lib/cardHubStatus.js            // （轻量）filter → 数据源桶的纯函数 + 单测
```
> 现 my-cards 是单文件 `.js`（含 JSX），拆分/加单测前按仓约定 `git mv *.js → *.jsx`（vitest import-analysis 不解析 `.js` 内 JSX）。

### 6.2 CardHub 数据管线
- hooks：`useScratchCard` / `useScratchCardNFT` / `useScratchCardPrizePool` / `useEntropyFee` / `useDrawWatcher` / `useDrawActions`（与现 my-cards 一致，集中在 CardHub）。
- **waiting**：`balanceOfCards` → `tokenOfOwnerByIndexOfCards`（`chunkedAll`）→ 去重 tokenId → 每组 `getCardOverview` + `balanceOf` → 过滤 `balance>0` → 批量 `getNftSVG`。（＝现 `MyCards.refresh` 逻辑。）**每组派生 `status = getCardStatus(ov.card)`（active/paused/stopped/unknown）供 §6.1 状态门禁用。**
- **drawing**：`watcher.watched.filter(w => w.status !== 'drawn')`。
- **drawn**：`balanceOfTickets` → `tokenOfOwnerByIndexOfTickets` → `getTicket`（`chunkedAll`）→ 批量 `getNftSVG`。（＝现 `MyTickets.refresh` 逻辑。）
- 顶部 `PendingPayouts`（从现 my-tickets 原样迁入，`scPool.pendingPayoutOf` / `claimPayout`）。

> **状态门禁（F9，重要修正）**：`WaitingCardCard` 必须渲染 `<CardStatusBadge status/>`，且当 `status !== 'active'`（paused/stopped）时**禁用「开奖」入口并给出理由**（paused →「已暂停，暂不可开奖」；stopped →「已停售」）。否则 `burnCardForDraw` 在 `card.isPaused/isStopped` 时**必 revert**（`ErrorCardPaused`/`ErrorCardStopped`，见 `ScratchCardNFT.sol`），用户会被引导刮开后吃到必然失败。**注**：此缺陷现 my-cards 也存在（`page.js:317` 无条件渲染开奖按钮），本次一并修。

### 6.3 开奖手势流程（需求 3，核心新增）

> ⚠️ **方案 review 修正（F2/F4/F7/F9）**：`ScratchOverlay` **无 reset API**、`onReveal` 在「揭示 children」**之后**才触发、且只在 pointer-up 触发一次而不可就地复位（详见组件 `revealed` 内部状态，仅 unmount 才清）。因此 DrawGate 必须把 `ScratchOverlay` 当**纯手势探测器**用，并自管「开奖中」态与失败复位——组件 API 保持不变（`git` 不改 `ScratchOverlay`），复位靠调用方 `key` 重挂载。

`WaitingCardCard`（**仅 `status==='active'` 才可开**，见 §6.1 状态门禁）上的「开奖」按钮 → 打开 `DrawGate`：

1. **选张数**：`min(balance, MaxDrawQuantity=10)` 为上限。控件 = 共享 `QuantityStepper`（从 card 页抽出，见 §13/F3）+「全开」快捷（置为上限）。**只展示 entropy fee 提示（`EntropyFeeHint`）+ 文案「已持有 · 开奖仅支付 entropy fee（卡价购买时已付）」——不展示单价**（F4：`draw(tokenId,N)` 不拉 payToken，卡价买入时已付）。可选展示头奖/持有数作背景信息。
2. **刮开手势**：确认张数后渲染 `ScratchOverlay`，其 **`children` 只放静态卡面 `CardSvgImage`**（**不要**把「开奖中…」放到刮层下——它会在刮开瞬间、交易 resolve 前就显示）。label = 「刮开开奖 × N」。
3. **刮开 → 触发交易**（`onReveal` 视为 **at-least-once**，F7）：DrawGate 提供 `handleReveal`，用 `submittedRef` 幂等守卫防 StrictMode / 双触发重复发交易：
   ```js
   const submittedRef = useRef(false);
   const handleReveal = useCallback(async () => {
     if (submittedRef.current) return;
     submittedRef.current = true;
     setPhase('submitting');                 // DrawGate 自管「开奖中」占位，非刮层 children
     try {
       const [tx, status, meta] = await sc.draw(tokenId, qty);
       if (tx && status === 'success') {
         await persistPendingFromReceipt({ /* eventName:'ScratchCardDrawRequested', kind:'draw',
             addPending: watcher.addPending, userRandomNumber: meta?.userRandomNumber, ... */ });
         await sc.invalidateContractReads?.();
         onDrawn(tokenId, qty);              // 乐观扣减 waiting 分组 balance -= qty（≤0 移出）
         setFilter('drawing');               // 需求 9：切到 drawing
         closeGate();
       } else { throw new Error('tx not confirmed'); }
     } catch (e) {
       toast('error', ...);
       submittedRef.current = false;         // 重新武装
       setAttempt((n) => n + 1);             // 通过 key 重挂载 ScratchOverlay 以再刮
     }
   }, [tokenId, qty]);
   // <ScratchOverlay key={attempt} onReveal={handleReveal} label={刮开开奖 ×N}> <CardSvgImage/> </ScratchOverlay>
   ```
   - **成功**：persist 落 Drawing → `invalidateContractReads` → waiting 乐观扣减 → `setFilter('drawing')` → 关闭 DrawGate。
   - **失败/拒签**：toast 错误 + 复位 `submittedRef` + **bump `attempt` 令 `<ScratchOverlay key={attempt}>` 重挂载**（唯一不改组件 API 的再刮方式）。不写 pending → 不进 Drawing tab。

> **手势语义（必须在 UI 文案讲清）**：Pyth 回调是异步的，**刮开的一刻并不知道中奖结果**。刮开只是「确认并发起开奖」的仪式手势；结果在 Drawing→Drawn 完成后由 NFT 呈现。刮层下只放静态卡面；「开奖中…」由 DrawGate 在**发交易成功后**渲染。
>
> **D2 已锁：一次开 N 张用单个刮层手势触发整批 `draw(tokenId, N)`**（对齐合约单笔多张，文案「刮开开奖 × N」）。

### 6.4 Drawing 态
- 复用 `<PendingDrawList entries={drawing} onReveal onRetry onForget busy txExplorer />`（`onReveal`/`onRetry` = 现 my-cards 的实现，原样保留）。
- **自动刷新 + 自动切 tab（需求 9）**——**注意：彩票 `tickets.jsx` 的 `drawnKey` effect 并不 `setFilter`（仅 forget+invalidate+refresh 原地更新）；本页的 `setFilter('drawn')` 是净新增行为，须自行处理下面两个坑（F10/F11）**：

  **(a) 陈旧闭包 + 多在途抢焦点（F10）**：deps 保持 `[drawnKey]` + forget-first（否则 effect 会反复触发）；当前 tab 不能从 effect 闭包读 `filter`（会读到 drawnKey 变更那刻的旧值），改用 **ref**；且**仅当这是最后一个在途 seq**时才切，避免多张并发开奖时「第一张完成就把用户从 drawing 拽走、其余还在途」：
  ```js
  const filterRef = useRef(filter); filterRef.current = filter;   // 组件顶部
  useEffect(() => {
    if (!drawnKey) return;
    (async () => {
      await sc.invalidateContractReads?.();
      await refreshDrawn();                                       // 先确认票已铸出（见 b）
      const stillInFlight = watcher.watched.some((w) => w.status !== 'drawn');
      if (filterRef.current === 'drawing' && !stillInFlight) setFilter('drawn');
      // 仅在票确认落地后再 forget（见 b）
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawnKey]);
  ```

  **(b) forget 早于票确认会搁浅已结算 seq（F11）**：**不要**像彩票那样 forget-first。顺序改为 `invalidateContractReads()` → 重拉 drawn（`balanceOfTickets`/`getTicket`）→ **确认新票在列表后才 `watcher.forget(seq)`**。若重拉抛错：**保留** seq（不 forget）、**不**把 drawn 列表清空成 `[]`（否则已结算 seq 既不在 Drawing 也无票可显示 → 掉进「无桶」空隙，且 scratchcard 无 `all` filter 兜底），下个 poll 再重试。可选：为已翻 `drawn` 但票尚未加载的 seq 渲染短暂「结算中」占位。

### 6.5 Drawn 态（需求 5 + 需求 8）
- `DrawnTicketCard`：`<NftSvgImage src={svgUri} />`（**点击放大灯箱**，需求 8）+ 中奖/空奖标签：
  - 中奖：`border-success` + `winner` 徽章 + `{fmt(bonus)} {coinName}`（`bonus × 10**dec` 再 `formatAmount`）。
  - 空奖：muted + `empty` 标签。
- **移除 `ScratchOverlay`**（不再盖奖金）。filter 保留可选的「仅中奖」二级筛选（现 my-tickets 的 all/winning 可作为 drawn tab 内的子筛选，非必须）。

### 6.6 NFT 点开放大统一（需求 8）
- waiting（`WaitingCardCard`）、DrawGate 卡面、drawn（`DrawnTicketCard`）三处的图像**统一走 `NftSvgImage`**（`CardSvgImage` 已是其包装，自带灯箱 + Esc/背景关闭 + body 滚动锁）。
- 批量 `getNftSVG`（`chunkedAll`）拉 data-URI 作 `src` 传入，避免逐卡 tokenURI 突发；单卡（DrawGate）可 `fetchSvg` 自取。

---

## 7. 缓存 / 刷新一致性

| 场景 | 处理 |
|------|------|
| 刮开发起 `draw` 成功 | `invalidateContractReads()`（NFT + ScratchCard 前缀）+ waiting 乐观扣减 + refresh |
| Pyth 回调翻 `drawn`（无本地 tx，60s 缓存不失效） | `drawnKey` effect（**F11 修正**）：`invalidateContractReads()` → 重拉 drawn → **确认新票在列表后才 `forget(seq)`**；重拉失败则**保留 seq、不清空 drawn 列表**，下个 poll 重试（否则已结算 seq 掉进无桶空隙） |
| 领取 payout / claim | 现 `PendingPayouts` 逻辑保留，成功后 refresh |
| 本地链重置遗留孤儿 pending | **F13 修正：不照搬彩票 GC**。彩票 GC 安全依赖独立的 per-seq 链上见证（`ticket.drawState===NONE`）；scratchcard 在途窗口 **Card 已 burn、Ticket 未铸**，唯一 per-seq 信号就是产生 `'unknown'` 的 `getRequest(seq)` 本身，无独立守卫。**结论：不做自动 GC**，依赖 `PendingDrawList`/`DrawProgress` 已有的**手动 `onForget`**（`DrawProgress.jsx:138` 对 unknown/drawn 已提供 dismiss）。若确要自动，须同时满足「超过 `entropyTimeout`」+「连续 N 个 poll `exists=false`」并以「stale — forget?」提示而非静默删除。 |

---

## 8. 关键决策与取舍（Decision Log）

| # | 决策 | 结论 | 备选 / 说明 |
|---|------|------|------------|
| D1 | 购买页 `buyAndDraw` 是否加刮开手势 | ✅**已锁：不加**，保持一笔交易的「买并开」快车道 | 备选：买并开也先刮再发交易——与「购买页不承载开奖流程」相悖，体验割裂。 |
| D2 | 一次开 N 张的刮层数量 | ✅**已锁：单个手势**触发整批 `draw(tokenId,N)` | 备选：N 个刮层逐张刮——交互冗长，合约本就单笔多张。 |
| D3 | 旧 `/my-tickets` 路由 | 保留重定向 stub → `my-cards?tab=drawn` | 备选：直接删除（书签 404）。 |
| D4 | drawn 列表加载时机 | 切到 drawn tab 懒加载（SVG 重） | 备选：三源首屏全加载——首屏 RPC 偏重。 |
| D5 | 刮层下展示什么 | **仅静态卡面**（F2 修正）；「开奖中」由 DrawGate 在发交易成功后自管、**不放刮层 children** | 不可展示奖金——回调前无结果。刮层 children 会在刮开瞬间（tx resolve 前）显示，故 placeholder 不能塞刮层下。 |
| D6 | drawn 内是否保留「仅中奖」子筛选 | 保留（低成本，复用现逻辑） | 可选，不影响主结构。 |
| D7 | 开奖后自动切 tab | ✅**已锁**：买→waiting、买并开→drawing、刮开发起→drawing、回调完成→drawn（§3.3） | 回调完成自动切 drawn 仅在用户仍停留 drawing 时生效（§6.4 护栏）。 |
| D8 | NFT 放大 | ✅**已锁**：waiting / DrawGate / drawn 三处全部 `NftSvgImage` 灯箱 | — |

---

## 9. i18n 改动（7 语言：`messages/*.json`）

`ScratchCard` 命名空间下：
- **新增**：`mine.filterWaiting` / `mine.filterDrawing` / `mine.filterDrawn`；`mine.drawGate.*`（选张数标题、全开、「刮开开奖 × {n}」label、开奖中占位、fee 提示）；`mine.drawnEmpty` / `mine.waitingEmpty` / `mine.drawingEmpty`。
- **复用/微调**：`mine.tabCards` / `mine.tabTickets`（并入 filter 文案）、`mine.drawSuccess`、`mine.inflightTitle`、`common.winner` / `common.empty` / `common.revealPrize`。
- **`Nav.myCards`** 文案：「我的卡」→「我的刮刮卡」（涵盖三态）；删 `Nav.myTickets`（或保留供 stub）。
- 先补 `en.json` + `zh-CN.json`，其余 `ja/pt/es/fr/zh-HK` 同步键（可暂用中/英兜底，对齐仓库 i18n 暂缓策略）。

---

## 10. 测试计划

### 10.1 单测（Vitest，`components/__tests__`）
- `DrawGate.test.jsx`（新）：张数上限 `min(balance,10)`、全开、`onReveal` → 触发**恰好一次** `draw(tokenId,qty)`；qty 超上限被 clamp；**失败/拒签 → `submittedRef` 复位 + `attempt` bump 令 `ScratchOverlay` 重挂载可再刮**（F2/F7）；**StrictMode 包裹下 onReveal 双触发仍只发一次 draw**（F7，`render(..., { wrapper: StrictMode })`）。
- `WaitingCardCard.test.jsx`（新，F9）：`status==='active'` 才渲染可点「开奖」入口；paused/stopped → 入口 disabled + 理由文案 + `CardStatusBadge`。
- `cardHubStatus.test.js`（新）：filter → 数据源桶纯函数；drawing 排除 `drawn`。
- `DrawnTicketCard.test.jsx`（新）：中奖/空奖渲染、`bonus × 10**dec` 格式化（防尘埃回归，`drawn-ticket-award` testid）、渲染 `NftSvgImage` 而非 `ScratchOverlay`。
- `ScratchOverlay.test.jsx`（现有）：组件 API 未变，保持绿；补 StrictMode 下 onReveal 恰一次的用例（锁 at-least-once 契约边界，F7）。

### 10.2 E2E（Playwright，`e2e/`）——需更新/新增
> ⚠️ **方案 review 修正（F0/F1/F5）**：下列每条已核对**真实 spec 现状**，标注是「重写」还是「基本不受影响」，避免误判工作量。链上态断言（余额/票数 delta/整枚 payout guard）大多可复用，交互路径与显示落点变了。

- **`08-scratch-draw-held.spec.js`（整段重写，F0）**：① **触发**：把 `getByRole('button',{name:/^draw \d+/i}).click()`（现 my-cards 直发 WriteBtn）换成 **waiting tab → 打开 DrawGate → 选张数 → 刮开手势发起 `draw`**；② **显示**：删 `page.goto('.../my-tickets')` + `/ticket #/i`·`/winner/i` 断言（my-tickets 变 redirect stub），改在 **my-cards drawn tab（`DrawnTicketCard`）**断言中奖 + 防尘埃 guard（核对新组件的中奖/空奖真实文案，别假设仍是 "Winner"）；③ **保留**：`readCardBalance`/held、`readTicketsCount` delta、整枚 payout guard（链上读，不变）。
- **`09-scratch-buy-and-draw.spec.js`**：买并开后跳 my-cards 落 **drawing** tab；bonus 整枚/防尘埃断言随之落到 drawn tab（本 spec 现有 `/drawn/i`·`/bonus/i` 断言本就在跳转后的 my-tickets 上，重指到 my-cards drawn）。
- **`13-scratch-lifecycle.spec.js`（基本不受影响，F1 纠正）**：**它不是买→开→回调→drawn 生命周期 spec，而是创建者 pause→stop→退款 spec**。唯一 card 页断言（paused 时 `buy & draw` 按钮 disabled）在收敛后仍成立（card 页保留 buyAndDraw CTA）。**无需重写**；drawn-NFT 渲染断言不要挂到这里（见下条新增项）。
- **`16-retry-recovery.spec.js`**：reveal/retry 从 my-cards drawing tab 触发（PendingDrawList 原样保留）。
- **`17-scratch-payout-wiring.spec.js`（重指 payout 落点，F5）**：现 `page.goto('.../my-tickets')` → `/no pending payouts/i`（:43-45）重指到 my-cards CardHub 顶部（PendingPayouts 迁入）。
- **`18-scratch-display-values.spec.js`（不受影响，F5 纠正）**：它断言的是 **Card 价格/奖金显示**（mint-card / manage-cards / buy-card explore / buyer card 详情，13 USD / 77），**不涉及 my-tickets/my-cards、不碰 ticket bonus**。本次改动不动这些断言。（卡详情开奖按钮移除由 07/10 覆盖。）
- **`07-scratch-buy-no-draw.spec.js` / `10-scratch-validation.spec.js`**：购买页收敛后校验「开已持有卡」按钮（`t('card.drawHeldCta')` CTA）**已移除**、买/买并开张数上限校验仍在。
- **新增 my-cards drawn 生命周期断言**（原误挂到 13 的那条）：买→开→回调完成→**drawn tab 渲染 Ticket NFT（`ticket-nft-image`）而非 `ScratchOverlay`**——可作为独立新 spec，或折进 08/09。
- **自动切 tab 断言（需求 9）**：买 only → 落 `card-filter-waiting`；买并开 → `card-filter-drawing`；waiting 刮开发起 → 切 drawing；回调完成（mock/anvil 推进）→ **有条件**切 drawn（用户仍在 drawing 且无其他在途）。断言活动 tab 读 `aria-selected`/`data-active`（见 §10.3），不靠内容推断。
- **NFT 放大断言（需求 8）**：waiting / drawn 点击图 → 出现 `nft-lightbox`，Esc/背景关闭。
- 参考先例：`18-lottery-my-tickets-redesign.spec.js`（彩票三态 filter e2e）作为本页 e2e 骨架。
- E2E 后跑 build 前记得 `rm -rf .next`（next dev 污染缓存的既知坑）。

### 10.3 testid 契约（F8 新增，实现方须按此埋点，否则 e2e 无法挂载）
| 组件 / 元素 | testid / 属性 | 用途 |
|------|------|------|
| CardHub filter tabs | `card-filter-waiting` / `card-filter-drawing` / `card-filter-drawn`（镜像 `ticket-filter-${v}`）+ 活动态 `aria-selected` 或 `data-active` | filter 点击 + 需求 9 自动切 tab 断言 |
| `WaitingCardCard` / `DrawnTicketCard` 根 | `data-testid="scratch-card"` + `data-token-id={tokenId}`（镜像 `TicketCard` :53-54） | 按 tokenId 定位（共享/累积 anvil 链上稳定选择） |
| WaitingCardCard 开奖入口 | WriteBtn `dataTestId="card-action-open-gate"`（writeBtn 已转发 dataTestId） | 打开 DrawGate |
| DrawGate 发起按钮 / 刮层 | `card-action-draw-confirm`（刮开手势的可达触发点，兼作键盘回退） | 发起 draw |
| DrawnTicketCard 中奖金额 span | `data-testid="drawn-ticket-award"` | 防尘埃/整枚 GLC 断言 |
| Drawn / DrawGate 的 NFT | 保持 `ticket-nft-image` / `nft-lightbox` 默认（`NftSvgImage` 免费提供，勿覆盖 testId） | 需求 8 放大 |

---

## 11. 分阶段实施

1. **P0 导航 + 骨架**：`layout.js` 去 my-tickets；`my-cards/page.js` 拆薄壳 + `CardHub`；three-source 加载 + filter（waiting/drawing/drawn）跑通（drawing/drawn 直接搬现有逻辑）。旧 my-tickets → stub 重定向。
2. **P1 购买页收敛**：`card/page.js` 移除开持有卡 + 在途/恢复 UI；`buyAndDraw` 落库改用共享 `addPending` 直写；跳转带 `?tab=drawing`。
3. **P2 开奖手势**：抽共享 `QuantityStepper`（F3）；`DrawGate`（张数选择 + `ScratchOverlay` 纯手势 + `submittedRef` 幂等 + 失败 `key` 重挂载，F2/F7）触发 `draw` + waiting 乐观扣减 + `invalidateContractReads`；WaitingCardCard 状态门禁（F9）。
4. **P3 Drawn NFT**：`DrawnTicketCard` 用 `NftSvgImage`，移除刮层盖奖金；埋 §10.3 testid。
5. **P4 一致性**：`drawnKey` effect（filterRef + forget-after-confirm + last-in-flight 门，F10/F11）、缓存失效、乐观态、buyAndDraw null 兜底（F12）。
6. **P5 i18n + 测试**：补 7 语言键；单测 + e2e 更新至绿。

---

## 12. 风险与回归

- **单位回归**：drawn 的 `bonus` 整枚 vs wei——务必 `× 10**dec` 再格式化（现 my-tickets 已对，迁移时别改坏）。
- **死循环回归**：新组件从 props 取 hook 实例，勿在子组件重复 `useScratchCard*`（`useStableApi` 身份稳定约定）。
- **缓存滞后**：Card 余额 / ticket 列表 60s 缓存 + 外部回调无本地失效 → 必须 `invalidateContractReads` + `drawnKey` 自动刷新，否则「开了卡还在 waiting」「回调完 Drawn 不出新票」。
- **在途交接**：购买页买并开 → my-cards 的 watcher 靠同一 localStorage 桶读取；确认 `STORAGE_PREFIX`、`chainId`、`address` 三者一致（换链/换账号桶隔离）。
- **静态导出**：重定向 stub 用客户端 `router.replace`，非服务端 redirect。
- **手势可达性**：`ScratchOverlay` 已有键盘/无 Canvas 回退（focus 即揭示），迁移后仍需保证键盘用户能触发开奖。
- **onReveal at-least-once（F7）**：`ScratchOverlay` 在 `setRevealed` updater 内触发副作用（非纯），React StrictMode 下可能双触发 → DrawGate 必须 `submittedRef` 幂等守卫，避免重复发 `draw`（重复付 entropy fee + 重复 burn 卡）。
- **状态门禁（F9）**：paused/stopped 卡若不禁开奖入口，`burnCardForDraw` 必 revert，用户白刮 + 困惑。WaitingCardCard 依 `getCardStatus` 门禁。
- **drawn 刷新失败搁浅（F11）**：`forget(seq)` 必须在票确认落地后，且失败不清空 drawn 列表，否则已结算 seq 掉进无桶空隙（scratchcard 无 all filter 兜底）。

---

## 13. 涉及文件清单

**改**
- [scratchcard/layout.js](../src/app/launch/scratchcard/layout.js)：删 my-tickets nav 项。
- [scratchcard/card/page.js](../src/app/launch/scratchcard/card/page.js)：收敛为只买/买并开；移除开持有卡 + 在途/恢复；`buyAndDraw` 落库改直写；**抽出内联 `QuantityStepper`（:648）到共享组件**（F3）。
- [scratchcard/my-cards/page.js](../src/app/launch/scratchcard/my-cards/page.js)：改薄壳 → `CardHub`（`git mv` 到 `.jsx`）。

**新增**
- `my-cards/components/CardHub.jsx` / `WaitingCardCard.jsx` / `DrawGate.jsx` / `DrawnTicketCard.jsx`
- `my-cards/lib/cardHubStatus.js`（+ 单测）
- **`scratchcard/components/QuantityStepper.jsx`（F3）**：从 `card/page.js:648` 抽出的共享控件（与 `CardSvgImage` 同级 co-locate），card 页与 `DrawGate` 都 import；**不要**从 page.js export（App Router page 不宜导出共享 UI）。
- 对应 `__tests__/*.test.jsx`

**迁移 / 删除**
- `scratchcard/my-tickets/page.js` → 重定向 stub；`PendingPayouts` 迁入 `CardHub`；`MyTickets` 逻辑并入 drawn 分支。
- `ScratchOverlay` 在 my-tickets 的用法删除，改由 `DrawGate` 复用（组件文件不动）。

**不动**
- `buy-card`（Explore 目录）、`mint-card`、`manage-cards`、`ProbabilityTable`、`useDrawWatcher`/`useDrawActions`/`useEntropyFee`、`rpcChunk`、合约 ABI。
