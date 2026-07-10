# Tasks — scratchcard-draw-reveal-redesign

> 参考 `design.md` 决策与 `interface/doc/scratchcard-draw-reveal-redesign.md` 细节；review 修正编号 F2/F3/F6/F7/F9/F10/F11/F12。

## 1. 导航与骨架（P0）

- [x] 1.1 `scratchcard/layout.js`：`subNav` 移除 `my-tickets` 项（保留 buy-card / my-cards / mint-card / manage-cards）
- [x] 1.2 `scratchcard/my-tickets/page.js`：改为客户端重定向 stub（`useEffect` → `router.replace('/launch/scratchcard/my-cards?tab=drawn')`）；删除/迁出其余组件
- [x] 1.3 `git mv scratchcard/my-cards/page.js → page.jsx`（vitest 不解析 .js 内 JSX）；`my-cards/page.js` 收为薄壳（连接/合约守卫 → `<CardHub/>`）
- [x] 1.4 新建 `my-cards/components/CardHub.jsx`：filter 状态（waiting/drawing/drawn，默认 waiting，读 `?tab=` 初始化）+ 三 filter tab（testid `card-filter-*` + `aria-selected`/`data-active`）+ 计数徽章
- [x] 1.5 新建 `my-cards/lib/cardHubStatus.js`：filter → 数据源桶纯函数（drawing 排除 `drawn`）
- [x] 1.6 CardHub 集中 hooks（`useScratchCard` / `useScratchCardNFT` / `useScratchCardPrizePool` / `useEntropyFee` / `useDrawWatcher` / `useDrawActions`）；子组件从 props 取实例（勿重复建 hook，`useStableApi` 约定）

## 2. 三数据源接线（P0）

- [x] 2.1 waiting 源：`balanceOfCards` → `tokenOfOwnerByIndexOfCards`（`chunkedAll`）→ 去重分组 → `getCardOverview`+`balanceOf` → `balance>0` → 批量 `getNftSVG`；每组派生 `getCardStatus`
- [x] 2.2 drawing 源：`watcher.watched.filter(w => w.status !== 'drawn')`，复用 `<PendingDrawList>` + `onReveal`/`onRetry`（搬现 my-cards 实现，恢复互斥/二次确认不变）
- [x] 2.3 drawn 源：`balanceOfTickets` → `tokenOfOwnerByIndexOfTickets` → `getTicket`（`chunkedAll`）→ 批量 `getNftSVG`；切到 drawn tab 懒加载
- [x] 2.4 顶部 `PendingPayouts`（从 my-tickets 原样迁入 CardHub：`scPool.pendingPayoutOf` / `claimPayout`）

## 3. 购买页收敛（P1）

- [x] 3.1 `card/page.js`：移除 `onDrawExisting`「开已持有卡」按钮及分支
- [x] 3.2 `card/page.js`：移除本卡在途块（`pendingForThisCard` + `<PendingDrawList>` + `onReveal`/`onRetry`/`recoverBusy`）与相关 import（`useDrawWatcher`/`useDrawActions`/RequestRetried 解码）
- [x] 3.3 `card/page.js`：buyAndDraw 落库改用共享 `addPending`（`@/launch/lib/pendingDraws`）直写桶（绑定 prefix/chainId/address 闭包），不挂 watcher
- [x] 3.4 `card/page.js`：`heldBalance>0` 提示条降级为纯文案 +「去 my-cards 开奖」链接
- [x] 3.5 抽出 `scratchcard/components/QuantityStepper.jsx`（从 `card/page.js:648`），card 页替换内联定义并 import（F3）

## 4. 开奖手势 DrawGate（P2）

- [x] 4.1 新建 `my-cards/components/WaitingCardCard.jsx`：卡面（`NftSvgImage` 可放大）+ 持有数 + `CardStatusBadge` + 开奖入口（WriteBtn `dataTestId="card-action-open-gate"`）；`data-testid="scratch-card"` + `data-token-id`
- [x] 4.2 WaitingCardCard 状态门禁（F9）：`status!=='active'` 时开奖入口 disabled + 理由（paused/stopped）
- [x] 4.3 新建 `my-cards/components/DrawGate.jsx`：`QuantityStepper`（上限 `min(balance,10)`）+「全开」+ `EntropyFeeHint` + 文案「开奖仅付 entropy fee」（不展示单价，F4）
- [x] 4.4 DrawGate 手势：`<ScratchOverlay key={attempt}>` children 仅静态卡面（F2，不放「开奖中」）；`handleReveal` 用 `submittedRef` 幂等（F7）
- [x] 4.5 DrawGate 成功路径：`draw(tokenId,qty)` → `persistPendingFromReceipt(kind:'draw')` → `invalidateContractReads` → waiting 乐观扣减（`balance-=qty`，≤0 移出）→ `setFilter('drawing')` → 关闭；`card-action-draw-confirm` testid
- [x] 4.6 DrawGate 失败路径：toast + 复位 `submittedRef` + bump `attempt` 重挂载 ScratchOverlay（F2）；「开奖中」占位由 DrawGate 状态驱动（发交易成功后）
- [x] 4.7 DrawGate persist-null 兜底（与 buyAndDraw/F12 对称）：`draw` 成功但 `persistPendingFromReceipt` 返回 null → 软提示 + 切 `drawn` tab（卡已 burn/fee 已付，靠链上票自愈），不停留空 drawing

## 5. Drawn NFT 展示（P3）

- [x] 5.1 新建 `my-cards/components/DrawnTicketCard.jsx`：`NftSvgImage`（`ticket-nft-image` 可放大 `nft-lightbox`）+ 中奖/空奖标签；`data-testid="scratch-card"` + `data-token-id`
- [x] 5.2 中奖金额格式化 `bonus × 10**dec` 再 `formatAmount`（防尘埃），`data-testid="drawn-ticket-award"`；**不**使用 `ScratchOverlay`
- [x] 5.3 （可选）drawn 内保留「仅中奖」二级筛选（复用现 my-tickets all/winning）

## 6. 一致性与自动切 tab（P4）

- [x] 6.1 自动切 tab：买→waiting、买并开→drawing（card 页 `router.push('?tab=...')`）；waiting 刮开发起→`setFilter('drawing')`
- [x] 6.2 `drawnKey` effect（F10/F11）：`filterRef` 读当前 filter；顺序 invalidate → 重拉 drawn → 确认票在列表后才 `forget(seq)`；重拉失败保留 seq、不清空 drawn 列表
- [x] 6.3 回调完成有条件切 drawn（F6）：仅当 `filterRef==='drawing'` 且无其他在途 seq 时 `setFilter('drawn')`
- [x] 6.4 buyAndDraw persist 返回 null 兜底（F12）：软提示 + 跳 `?tab=drawn`
- [x] 6.5 不做不安全自动 GC（F13）：孤儿 pending 依赖 `PendingDrawList`/`DrawProgress` 已有手动 forget

## 7. i18n（P5）

- [x] 7.1 `messages/en.json` + `zh-CN.json`：`ScratchCard.mine.filterWaiting/Drawing/Drawn`、`mine.drawGate.*`（张数标题/全开/「刮开开奖 ×{n}」/开奖中占位/fee 文案）、`mine.waitingEmpty/drawingEmpty/drawnEmpty`；`Nav.myCards` 文案调整、删 `Nav.myTickets`（或留作 stub）
- [x] 7.2 其余 5 语言（`ja/pt/es/fr/zh-HK`）同步键（中/英兜底可）

## 8. 单测（P5）

- [x] 8.1 `DrawGate.test.jsx`：张数 clamp `min(balance,10)`/全开、`onReveal`→恰一次 `draw`、失败复位+`attempt` bump 可再刮、**StrictMode wrapper 下 onReveal 双触发仍只发一次**（F7）
- [x] 8.2 `WaitingCardCard.test.jsx`：active 才可点开奖；paused/stopped 禁用+理由+`CardStatusBadge`（F9）
- [x] 8.3 `cardHubStatus.test.js`：filter→桶纯函数；drawing 排除 drawn
- [x] 8.4 `DrawnTicketCard.test.jsx`：中奖/空奖渲染、`bonus×10**dec` 防尘埃、渲染 `NftSvgImage` 而非 `ScratchOverlay`
- [x] 8.5 `ScratchOverlay.test.jsx`：补 StrictMode 下 onReveal 恰一次用例（at-least-once 契约边界）
- [x] 8.6 `pnpm test:run` 全绿

## 9. E2E（P5，见 doc §10.2/§10.3）

- [x] 9.1 `08-scratch-draw-held.spec.js` 整段重写：触发改 DrawGate（waiting→选张数→刮开）；显示改 my-cards drawn tab；保留链上断言（余额/票数 delta/整枚 payout guard）
- [x] 9.2 `09-scratch-buy-and-draw.spec.js`：买并开落 drawing tab；bonus 断言重指到 drawn tab
- [x] 9.3 `16-retry-recovery.spec.js`：reveal/retry 从 my-cards drawing tab 触发
- [x] 9.4 `17-scratch-payout-wiring.spec.js`：payout 空态断言重指到 my-cards CardHub 顶部
- [x] 9.5 新增：买→开→回调完成→drawn tab 渲染 `ticket-nft-image` 而非刮层（独立 spec 或折进 08/09）
- [x] 9.6 新增自动切 tab 断言（买→waiting / 买并开→drawing / 刮开→drawing / 回调完成有条件→drawn，读 `aria-selected`/`data-active`）
- [x] 9.7 新增 NFT 放大断言（waiting/drawn 点击 → `nft-lightbox`，Esc/背景关闭）
- [x] 9.8 核对 07/10/13/18：07 ✓、13(创建者 pause/stop) ✓、18(卡显示值) ✓。**10-scratch-validation 已修复**：原断言在 mint step1 点过期的「select coin」按钮，但 issue 表单已是 4 步、paytoken 选择在 step04（CoinPicker，非按钮），且连接后自动预选 USDC；改用 `selectCoin(page,'GLC')` 助手（`formError` 在 awards 校验前先查 `!payCoin.name`，故须先选币）→ 单跑 33.5s 绿。属本分支既有的过期断言，顺带修复。
- [x] 9.9 `rm -rf .next` 后 `pnpm build` 验证静态导出（e2e next dev 污染缓存的既知坑）

## 10. 收尾

- [x] 10.1 `openspec validate scratchcard-draw-reveal-redesign --strict` 通过
- [x] 10.2 `pnpm lint` + `pnpm test:run` + e2e 全绿；更新 `doc/m4-execution-notes.md` 或新增执行记录


> **E2E 结果（2026-07-10）**：全量 43 用例，本 change 相关 e2e 全绿（06/07/08 DrawGate/09/16/17 + 13/18 无回归）。`10-scratch-validation`（本分支既有过期断言，与本 change 无关）应用户要求顺带更新到 4 步表单并单跑通过（33.5s）。全套 43/43 绿。
