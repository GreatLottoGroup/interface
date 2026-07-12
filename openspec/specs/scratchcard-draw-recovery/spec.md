# scratchcard-draw-recovery Specification

## Purpose
TBD - created by archiving change async-draw-frontend-scratchcard. Update Purpose after archive.
## Requirements
### Requirement: 恢复路径对齐 retryRequest（删除退款调用）

scratchcard 前端 MUST NOT 调用 `claimTimedOutDraw` 或 `claimFailedDraw`（合约已删除）。`recoverable` 态 SHALL 提供「手动揭示」与「重新抽奖（retryRequest）」两个动作，且二者在 UI 上 MUST 互斥；触发 retry 前 MUST 二次确认。

#### Scenario: 不再调用已删除的退款函数
- **WHEN** 一张卡的 draw 处于超时或回调失败
- **THEN** 前端展示手动揭示 / 重试动作，绝不调用 `claimTimedOutDraw`/`claimFailedDraw`

#### Scenario: 重试走基类签名
- **WHEN** 用户在 recoverable 态点击「重新抽奖」并确认
- **THEN** 调用 `retryRequest(oldSeq, newUserRandomNumber, deadline)`，附新 entropy fee

#### Scenario: 互斥与顺序
- **WHEN** 同一 recoverable 卡同时可手动揭示与重试
- **THEN** 两按钮单选互斥；用户必须先有机会手动揭示，点重试前弹二次确认

### Requirement: 付奖兜底打到独立 PrizePool

付奖兜底 `claimPayout()` 与查询 `pendingPayoutOf(user)` / `getPrizePool(tokenId)` MUST 打到独立部署的 ScratchCard PrizePool 地址，且 MUST NOT 传 `isEth`（单一币种 GLC）。

#### Scenario: claimPayout 无参且打到 PrizePool
- **WHEN** 用户领取兜底欠款
- **THEN** 调用独立 PrizePool 的 `claimPayout()`（无参数），非 ScratchCard 合约

#### Scenario: 查询无 isEth
- **WHEN** 前端读取待付兜底余额
- **THEN** 调用 `pendingPayoutOf(user)`（不带 isEth）

### Requirement: 地址 key 与彩票区分

address.json SHALL 暴露 `ScratchCardPrizePoolContractAddress`，与彩票 `PrizePoolContractAddress` 区分。scratchcard 付奖钩子 MUST 使用该专属 key。

#### Scenario: 专属 key 解析
- **WHEN** scratchcard 付奖钩子解析 PrizePool 地址
- **THEN** 读取 `ScratchCardPrizePoolContractAddress`（31337 已填本地部署值）

### Requirement: 采纳通用层并持久化恢复字段

scratchcard 的 `useDrawWatcher` / `useEntropyFee` SHALL 薄封装 C1 通用层（注入 ScratchCard 地址/ABI、`storagePrefix='scratchcard:pending:'`、entropy 配置）。draw 提交后持久化 MUST 写入 `userRandomNumber` 与 `entropyProvider`，以支撑手动揭示。

#### Scenario: 持久化携带 userContribution 与 provider
- **WHEN** 一次 draw / buyAndDraw 成功
- **THEN** pending entry 含 `userRandomNumber` 与请求时 `entropyProvider`

#### Scenario: 状态机为新四态
- **WHEN** watcher 分类 scratchcard pending
- **THEN** 仅产出 `requested`/`recoverable`/`drawn`/`unknown`（无退款态）

### Requirement: 不回归 scratchcard 既有功能

迁移 MUST 保持 scratchcard 既有单测通过；发行/购买/卡片浏览路径不受影响。

#### Scenario: 既有单测仍绿
- **WHEN** C2 合并后运行 scratchcard 既有单测与全套 vitest
- **THEN** 全部通过

### Requirement: My Card 内嵌 in-flight 恢复

`/launch/scratchcard/my-cards` SHALL 作为「我的刮刮卡」聚合页，用 filter = **waiting / Drawing / Drawn**（无 ALL，默认 `waiting`；`?tab=` 可深链初始化）承载三个互不相交的数据源：

- **waiting** = 用户持有的 Card（`balanceOfCards` + `tokenOfOwnerByIndexOfCards` 去重分组，`balanceOf>0`）。每张展示卡面（`NftSvgImage`，可放大）、持有数、`CardStatusBadge` 与「开奖」入口。
- **Drawing** = 在途开奖 seq（`useDrawWatcher` 的 `watched.filter(status!=='drawn')`），复用 `PendingDrawList` + 手动揭示 / 重试（恢复路径仍对齐 `retryRequest`，互斥与二次确认不变）。
- **Drawn** = 已铸出的 Ticket（`balanceOfTickets` + `tokenOfOwnerByIndexOfTickets` + `getTicket`）。

顶部 SHALL 承载 pending payouts（`pendingPayoutOf` + `claimPayout`，从原 my-tickets 迁入）。所有 draw/reveal/retry/watcher/entropy-fee 接线 SHALL 保留。当 `filter==='drawing'` 且无在途时该区可为空态。

#### Scenario: 三态 filter 承载三数据源
- **WHEN** 用户在 my-cards 切换 waiting / Drawing / Drawn
- **THEN** 分别展示持有的 Card / 在途开奖 seq（可揭示·重试）/ 已铸出的 Ticket；无 ALL filter

#### Scenario: Drawing 内嵌恢复
- **WHEN** 用户在 Drawing filter 且存在未完成 draw
- **THEN** 展示 `PendingDrawList`，可手动揭示 / 重试；恢复动作互斥且 retry 前二次确认

#### Scenario: 顶部待领取
- **WHEN** 用户有待领取兜底付奖
- **THEN** my-cards 顶部展示待领取区并可 `claimPayout()`（打到独立 PrizePool）

### Requirement: My Ticket 内嵌待领取

`/launch/scratchcard/my-tickets` SHALL 不再是独立页面，改为**客户端重定向 stub**（`router.replace('/launch/scratchcard/my-cards?tab=drawn')`），其原有职责（票列表、pending payouts）SHALL 迁入 my-cards 的 Drawn filter 与顶部待领取区。Drawn 态展示的 Ticket SHALL 用 `NftSvgImage` 渲染链上 NFT（可点击放大），**MUST NOT** 用 `ScratchOverlay` 刮层盖住奖金。付奖兜底仍打到独立 PrizePool。

#### Scenario: 旧 my-tickets 重定向
- **WHEN** 用户访问 `/launch/scratchcard/my-tickets`
- **THEN** 客户端重定向到 `/launch/scratchcard/my-cards?tab=drawn`

#### Scenario: Drawn 展示 NFT 而非刮层
- **WHEN** 用户在 Drawn filter 查看已开出的奖票
- **THEN** 展示 Ticket 的链上 NFT（`ticket-nft-image`，可放大出 `nft-lightbox`），中奖 / 空奖以标签呈现，不出现 `ScratchOverlay`

### Requirement: getCardOverviewBatch 分批不超上限

前端读取卡 overview 批量接口（Explore 浏览页与管理 scratchcard 视图）SHALL 按 ≤ 20（合约 `MAX_OVERVIEW_BATCH`）分批，避免触发链上 `ErrorBatchTooLarge`。

#### Scenario: 大目录分批
- **WHEN** 某查询返回超过 20 个 cardId
- **THEN** 前端按 ≤ 20 一批调用 `getCardOverviewBatch`，不触发 revert

### Requirement: 购买页收敛为只买 / 买并开

card 详情页（`scratchcard/card/page.js`）SHALL 只承载「购买」与「购买后立即开奖（buyAndDraw）」。它 MUST NOT 提供「开已持有卡」按钮，MUST NOT 渲染在途开奖进度 / 手动揭示 / 重试恢复 UI（这些迁入 my-cards）。buyAndDraw（D1：不加刮开手势）成功后 SHALL 用共享 `addPending`（`@/launch/lib/pendingDraws`）直写 `scratchcard:pending:` 桶（无需在购买页挂 `useDrawWatcher`），交接给 my-cards 的 watcher。

#### Scenario: 购买页无开奖流程
- **WHEN** 用户在 card 详情页
- **THEN** 只见购买 / 买并开动作，不见「开已持有卡」按钮与在途进度 / 恢复 UI

#### Scenario: 买并开落库并交接
- **WHEN** buyAndDraw 成功
- **THEN** 经共享 `addPending` 写入 pending 桶（含 `userRandomNumber` / `entropyProvider` / `quantity`），my-cards 挂载后从同桶读取并在 Drawing 展示

#### Scenario: 买并开 persist 失败兜底
- **WHEN** buyAndDraw 交易成功但回执解码失败（`persistPendingFromReceipt` 返回 null）
- **THEN** 给出软提示（进度追踪可能延迟）并跳 `?tab=drawn`，不跳空的 drawing tab

### Requirement: 开奖手势（DrawGate）与张数选择

在 waiting 对某张持有卡开奖 SHALL 经 DrawGate：先选张数（全开 / 手输，上限 `min(balance, 10)`），再以**单个** `ScratchOverlay` 手势（D2）触发整批 `draw(tokenId, N)`。`ScratchOverlay` SHALL 作纯手势探测器：其 `children` MUST 仅为静态卡面（`CardSvgImage`），「开奖中」占位 MUST 由 DrawGate 在**发交易成功后**自管、MUST NOT 置于刮层 children 下。DrawGate MUST 以 `submittedRef` 幂等守卫（`onReveal` 视为 at-least-once，防 StrictMode / 双触发重复发交易）；失败 / 拒签 SHALL 复位守卫并经 bump `key` 重挂载 `ScratchOverlay` 以再刮。DrawGate 只展示 entropy fee（开奖仅付 entropy fee，卡价买入时已付），MUST NOT 展示单价。

#### Scenario: 选张数后刮开发起
- **WHEN** 用户选定张数并刮开 `ScratchOverlay`（超过阈值）
- **THEN** 触发一次 `draw(tokenId, N)`；成功则落 pending → `invalidateContractReads` → waiting 乐观扣减 → 切 drawing → 关闭 DrawGate

#### Scenario: DrawGate persist 失败兜底（与买并开对称）
- **WHEN** `draw` 交易成功但 `persistPendingFromReceipt` 返回 null（回执解码失败，卡已 burn / fee 已付）
- **THEN** 给出软提示并切 `drawn` tab（读链上票，回调落地后自现），不停留空的 drawing tab

#### Scenario: 张数上限与全开
- **WHEN** 用户输入张数或点「全开」
- **THEN** 张数被 clamp 到 `min(balance, 10)`

#### Scenario: 幂等与失败再刮
- **WHEN** 手势在 StrictMode 下双触发，或交易失败 / 被拒
- **THEN** 至多发起一次 `draw`；失败时复位守卫并重挂载 `ScratchOverlay`，用户可再刮

### Requirement: 开奖入口状态门禁

WaitingCardCard SHALL 依 `getCardStatus(ov.card)` 门禁开奖入口：**仅** `status === 'stopped'` 时 MUST 禁用「开奖」入口并给出理由（「已停售」）；`paused` 卡的「开奖」入口 MUST 保持可用（暂停只停售、不影响已持卡人开奖，对齐上游合约 `burnCardForDraw` 仅对 `isStopped` revert）。任意状态下 SHALL 渲染 `CardStatusBadge`（含 PAUSED 徽章作信息展示）。

购买页对暂停卡的「禁买 / 禁 buyAndDraw」不受本需求影响（合约 `_buy` 仍对 `isPaused` revert）。

#### Scenario: stopped 卡禁开奖

- **WHEN** 持有卡处于 stopped
- **THEN** 开奖入口 disabled 并显示「已停售」理由，用户无法进入刮开手势

#### Scenario: paused 卡可开奖

- **WHEN** 持有卡处于 paused（未 stopped）
- **THEN** 「开奖」入口 enabled、不显示 can't-draw 理由，用户可进入 DrawGate 刮开手势
- **AND** 仍渲染 PAUSED 状态徽章

#### Scenario: active 卡可开奖

- **WHEN** 持有卡处于 active
- **THEN** 「开奖」入口 enabled、不显示 can't-draw 理由

### Requirement: 动作驱动自动切 tab

my-cards SHALL 按动作自动切换 filter：单独购买成功 → `waiting`；买并开成功 → `drawing`；waiting 刮开发起成功 → `drawing`；在途 seq 回调完成（watcher 翻 `drawn`）→ **有条件** `drawn`（仅当用户仍停留 `drawing` tab 且无其他在途 seq）。回调完成的自动切 SHALL 用 ref 读当前 filter（不从 effect 闭包读，避免陈旧值），并以 last-in-flight 为门（避免多张并发时首张完成即抢焦点）。

#### Scenario: 买 / 买并开 / 刮开的落点
- **WHEN** 单独购买 / 买并开 / waiting 刮开发起 分别成功
- **THEN** 分别落 waiting / drawing / drawing tab

#### Scenario: 回调完成有条件切 drawn
- **WHEN** 某在途 seq 回调完成
- **THEN** 仅当用户仍在 drawing 且无其他在途 seq 时切到 drawn；否则只更新计数与列表、不抢占 filter

### Requirement: drawnKey 自动刷新正确性

回调翻 `drawn` 的自动刷新（`drawnKey` effect）SHALL：先 `invalidateContractReads()` → 重拉 drawn（`balanceOfTickets` / `getTicket`）→ **确认新票在列表后才 `watcher.forget(seq)`**。重拉失败时 MUST 保留 seq（不 forget）且 MUST NOT 把 drawn 列表清空，下个 poll 重试；否则已结算 seq 会掉进「无桶」空隙（scratchcard 无 ALL filter 兜底）。孤儿 pending 的清理 SHALL 依赖已有的手动 `forget`（`PendingDrawList` / `DrawProgress`），MUST NOT 照搬彩票基于 `drawState===NONE` 的自动 GC（scratchcard 在途窗口 Card 已 burn、Ticket 未铸，无独立 per-seq 见证）。

#### Scenario: forget 晚于票确认
- **WHEN** 某 seq 翻 drawn 但重拉 drawn 列表失败
- **THEN** 保留该 seq、不清空 drawn 列表，下个 poll 重试；票确认落地后才 forget

#### Scenario: 不做不安全自动 GC
- **WHEN** 某 pending 被分类为 `unknown`
- **THEN** 不自动删除，仅提供手动 forget；若确要自动 GC，MUST 同时满足「超过 entropyTimeout」+「连续 N 次 poll exists=false」并以「stale — forget?」提示，MUST NOT 单次 `unknown` 静默删除

