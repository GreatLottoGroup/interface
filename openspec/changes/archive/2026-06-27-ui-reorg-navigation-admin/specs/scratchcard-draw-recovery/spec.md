## ADDED Requirements

### Requirement: My Card 内嵌 in-flight 恢复

`/launch/scratchcard/my-cards` SHALL 承载用户卡列表与 draw 动作，并将 in-flight draws（`useDrawWatcher` 的 watched 列表）折入本页：当 `watcher.watched.length > 0` 时，在卡列表上方渲染 in-flight 区（`PendingDrawList` + 手动揭示 / 重试动作），不再作为独立 tab。所有 draw/reveal/retry/watcher/entropy-fee 接线 SHALL 与原 Mine 页一致保留（恢复路径仍对齐 `retryRequest`，互斥与二次确认不变）。

#### Scenario: My Card 展示 in-flight
- **WHEN** 用户在 My Card 页且存在未完成 draw
- **THEN** 卡列表上方展示 in-flight 区，可手动揭示 / 重试；无未完成 draw 时该区不显示

### Requirement: My Ticket 内嵌待领取

`/launch/scratchcard/my-tickets` SHALL 承载用户票列表（含揭示 overlay），并将 pending payouts（`pendingPayoutOf` + `claimPayout`）折入本页（票列表上方），不再作为独立 tab。付奖兜底仍打到独立 PrizePool（与既有 spec 一致）。

#### Scenario: My Ticket 展示待领取
- **WHEN** 用户在 My Ticket 页且有待领取付奖
- **THEN** 票列表上方展示待领取区，可 claim；无待领取时展示空态

### Requirement: getCardOverviewBatch 分批不超上限

前端读取卡 overview 批量接口（Explore 浏览页与管理 scratchcard 视图）SHALL 按 ≤ 20（合约 `MAX_OVERVIEW_BATCH`）分批，避免触发链上 `ErrorBatchTooLarge`。

#### Scenario: 大目录分批
- **WHEN** 某查询返回超过 20 个 cardId
- **THEN** 前端按 ≤ 20 一批调用 `getCardOverviewBatch`，不触发 revert
