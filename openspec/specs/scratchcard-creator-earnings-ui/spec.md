# scratchcard-creator-earnings-ui Specification

## Purpose
TBD - created by archiving change creator-earnings-withdraw-ui. Update Purpose after archive.
## Requirements
### Requirement: ScratchCardPrizePool hook 暴露创建者分成 reads/write

`hooks/contracts/ScratchCardPrizePool.js` SHALL 暴露创建者分成账本的只读方法 `creatorPendingOf(tokenId)` / `creatorAccruedOf(tokenId)` / `creatorWithdrawnOf(tokenId)` / `creatorTotalAccrued()` / `creatorTotalWithdrawn()`（经 react-query 缓存的 `cachedRead`），以及写方法 `withdrawCreator(tokenId)`（经 `useWrite`，成功后 `invalidateContractReads()`）。hook 返回对象 SHALL 续经 `useStableApi` 包裹以保持引用稳定。

金额单位为 wei（GLC decimals=18），消费方 SHALL 以 `formatAmount(amount, GreatCoinDecimals)` 显示，SHALL NOT 使用 `formatWholeToken`。

#### Scenario: 读取单卡与全局账本
- **WHEN** 调用 `creatorPendingOf/creatorAccruedOf/creatorWithdrawnOf(tokenId)` 或 `creatorTotalAccrued/creatorTotalWithdrawn()`
- **THEN** SHALL 返回合约对应 getter 的 wei 值（经缓存）

#### Scenario: 提取写交易成功后失效缓存
- **WHEN** `withdrawCreator(tokenId)` 交易成功
- **THEN** SHALL `invalidateContractReads()`，使随后读取反映提取后的 pending/withdrawn

### Requirement: 创建者在详情页查询并提取单卡分成

刮刮卡 `manage-cards/detail` 页 SHALL 在当前账户为本卡创建者（地址**大小写不敏感**匹配 `overview.card.creator`，复用页面已有 `isCreator`）时展示「我的分成」区块，列出该卡 `creatorAccruedOf`（累计入账）/ `creatorWithdrawnOf`（累计已提）/ `creatorPendingOf`（待提取）三值（`formatAmount(v, 18)` + `GLC`），并提供「提取」按钮触发 `withdrawCreator(tokenId)`。`creatorPendingOf == 0` 时提取按钮 SHALL 为 disabled。三值 SHALL 分别带 `data-testid`：`creator-accrued` / `creator-withdrawn` / `creator-pending`。

非本人卡（`card.creator != 账户`）SHALL NOT 显示该区块与提取按钮。提取粒度为**单卡**（合约不提供批量），本页 SHALL NOT 提供跨卡批量提取。

#### Scenario: 本人卡展示分成并可提取
- **WHEN** 创建者打开自己某张有待提取分成的卡详情页
- **THEN** 「我的分成」区块 SHALL 显示 accrued/withdrawn/pending，「提取」按钮 SHALL enabled
- **WHEN** 点击「提取」且交易成功
- **THEN** SHALL 弹成功 toast 并刷新，pending 显示归 0、withdrawn 增加对应额

#### Scenario: 无待提取时按钮禁用
- **WHEN** 某本人卡 `creatorPendingOf == 0`
- **THEN** 「提取」按钮 SHALL disabled

#### Scenario: 非本人卡不显示提取
- **WHEN** 打开非本账户创建的卡详情页
- **THEN** SHALL NOT 渲染「我的分成」区块与提取按钮

