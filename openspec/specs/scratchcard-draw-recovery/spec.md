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

