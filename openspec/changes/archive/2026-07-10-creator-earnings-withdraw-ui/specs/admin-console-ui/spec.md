## ADDED Requirements

### Requirement: 管理端创建者分成总览（独立模块）

管理 `scratchcard` 子路由 SHALL 在暂停/停止卡查询卡片**上方**渲染一个**独立的只读模块**（自己的 Card，标题「创建者分成」），经 `ScratchCardPrizePool` 的 `creatorTotalAccrued()` / `creatorTotalWithdrawn()` 读取平台全局值，展示两档：累计入账（`creatorTotalAccrued`）与累计已提（`creatorTotalWithdrawn`）。金额 SHALL 以 `formatAmount(v, GreatCoinDecimals)` 显示（wei / GLC 18-dec）。该模块为独立组件（不嵌在暂停/停止卡查询卡片内）、只读，SHALL NOT 提供任何写交易，且 SHALL NOT 展示「滞留/未提取」差值档。

#### Scenario: 独立模块展示平台分成两档

- **WHEN** owner 打开管理 scratchcard 子页
- **THEN** 页面 SHALL 在查询卡片上方渲染独立「创建者分成」Card
- **AND** 该 Card SHALL 显示 `creatorTotalAccrued`（累计入账）与 `creatorTotalWithdrawn`（累计已提）两档，单位 GLC
- **AND** SHALL NOT 显示 outstanding / 滞留差值档

#### Scenario: 提取后总览更新

- **WHEN** 某创建者提取分成后 owner 刷新该模块
- **THEN** `creatorTotalWithdrawn` SHALL 反映提取增量
