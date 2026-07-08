# async-draw-shared-layer Specification

## Purpose
TBD - created by archiving change async-draw-frontend-shared-layer. Update Purpose after archive.
## Requirements
### Requirement: 异步开奖状态机分类

通用层 SHALL 提供一个看护钩子 `useDrawWatcher`，把每个持久化的 pending 开奖请求按链上与 Pyth 状态分类为且仅为以下状态之一：`requested`、`recoverable`、`drawn`、`unknown`。`recoverable` SHALL 进一步区分 `timed-out` 与 `callback-failed` 两个子因，但二者前端处置相同。该钩子 MUST NOT 暴露任何"退款类"状态（`failed-claimable` / `timed-out-claimable` / `*-claimed`）。

#### Scenario: 请求在飞行中
- **WHEN** 链上 `getRequest(seq).exists == true` 且 `block.timestamp < requestedAt + entropyTimeout` 且 Pyth `callbackStatus != CALLBACK_FAILED`
- **THEN** 该 entry 分类为 `requested`

#### Scenario: 超时可恢复
- **WHEN** 链上 `getRequest(seq).exists == true` 且 `block.timestamp >= requestedAt + entropyTimeout`
- **THEN** 该 entry 分类为 `recoverable`，子因 `timed-out`

#### Scenario: 回调失败可恢复
- **WHEN** 链上 `getRequest(seq).exists == true` 且未超时，但 Pyth `getRequestV2(provider, seq).callbackStatus == CALLBACK_FAILED`
- **THEN** 该 entry 分类为 `recoverable`，子因 `callback-failed`

#### Scenario: 已开奖
- **WHEN** 链上 `getRequest(seq).exists == false` 且匹配到对应的 fulfilled 事件
- **THEN** 该 entry 分类为 `drawn`，并从持久化中移除

### Requirement: Entropy 费用查询

通用层 SHALL 提供 `useEntropyFee` 钩子，通过合约的**无参** `entropyFee()` 读取当前 Pyth 费用，按 chainId/合约地址缓存并定时刷新，并提供带 buffer 的费用值用于交易提交。

#### Scenario: 读取并缓存费用
- **WHEN** 消费端以合约地址 + abi 调用 `useEntropyFee`
- **THEN** 钩子返回 `{ fee, withBuffer, loading, error, refresh }`，其中 `withBuffer >= fee`

#### Scenario: 不带 gasLimit 参数
- **WHEN** 钩子调用合约费用函数
- **THEN** 调用签名为无参 `entropyFee()`（不传 gasLimit）

### Requirement: Pending 开奖持久化

通用层 SHALL 提供 `pendingDraws` lib，按 `(storagePrefix, chainId, account)` 分桶把 pending 开奖请求持久化到 localStorage。`storagePrefix` MUST 可参数化（如 `scratchcard:pending:` / `lottery:pending:`）。每个 entry MUST 至少包含 `seq`、`tokenId`、`requestedAt`、`userRandomNumber` 与 `entropyProvider`（请求时快照）。

#### Scenario: 写入与读取分桶隔离
- **WHEN** 不同 `(prefix, chainId, account)` 写入 pending
- **THEN** 各桶互不可见，按桶读取只返回该桶 entry

#### Scenario: entry 携带恢复所需字段
- **WHEN** 一条 pending entry 被写入
- **THEN** 它包含 `userRandomNumber`（作为手动揭示的 userContribution）与 `entropyProvider`（手动揭示按请求时 provider 查询）

#### Scenario: 旧数据缺字段时容错
- **WHEN** 读到历史 entry 缺少 `entropyProvider`
- **THEN** lib MUST NOT 抛错，缺失字段以 undefined 返回并由消费端回退到当前 provider

### Requirement: userRandomNumber 生成与校验

通用层 SHALL 提供 `userRandom` lib，用 CSPRNG 生成 32 字节非零 `userRandomNumber`，并提供格式+非零校验。

#### Scenario: 生成非零随机数
- **WHEN** 调用 `generateUserRandomNumber()`
- **THEN** 返回 `0x` 前缀的 32 字节 hex 且不等于 `bytes32(0)`

#### Scenario: 校验
- **WHEN** 以全零或格式非法值调用 `isValidUserRandomNumber`
- **THEN** 返回 false

### Requirement: 开奖请求事件解析

通用层 SHALL 提供 `drawReceipt` lib，从交易 receipt 中解析出 `sequenceNumber`，且解析的**事件名可参数化**（不同产品事件名不同）。

#### Scenario: 解析 sequenceNumber
- **WHEN** 以 receipt 与事件名（如 `LottoDrawRequested` / `ScratchCardDrawRequested`）调用解析函数
- **THEN** 返回含 `seq` 的解析结果；事件缺失时返回 null

### Requirement: 手动揭示恢复封装

通用层 SHALL 提供 `manualReveal` lib，封装 Pyth `revealWithCallback` 恢复通道：拉取 fortuna revelation、模拟并升档 gas、构造调用。fortuna URL 与 pythChainId 映射 MUST 为受管常量。变量命名 MUST 与 Pyth SDK 对齐（`providerRevelation`）。该 lib MUST 按 entry 中快照的 `entropyProvider`（而非当前 provider）查询 fortuna。

#### Scenario: 拉取 provider revelation
- **WHEN** 以 `(pythChainId, seq, provider)` 调用 `fetchRevelation`
- **THEN** 请求 fortuna 端点并返回 `providerRevelation`（hex bytes32）

#### Scenario: pythChainId 映射
- **WHEN** 给定 EVM chainId
- **THEN** lib 用受管常量映射到 Pyth chainlist 的字符串 ID（非 EVM chainId）

#### Scenario: gas 模拟升档
- **WHEN** `eth_call` 模拟 `revealWithCallback` 报 OOG
- **THEN** lib 提高 gas 上限重试模拟，模拟通过后以 ×1.5 余量构造提交

### Requirement: 统一开奖写操作钩子

通用层 SHALL 提供 `useDrawActions` 钩子，把 `requestDraw`、`retryRequest`、手动揭示、`claimPayout` 封装为产品无关写操作，由消费端注入合约地址、abi 与函数名映射。`retryRequest` 调用 MUST 使用基类签名 `retryRequest(oldSeq, newUserRandomNumber, deadline)` 并携带新生成的 userRandom 与新付的 entropy fee。

#### Scenario: retry 使用基类签名
- **WHEN** 消费端对一个 `recoverable` 请求触发 retry
- **THEN** 钩子调用 `retryRequest(oldSeq, newUserRandomNumber, deadline)`，`newUserRandomNumber` 为新生成的非零值，`msg.value >= entropyFee()`

#### Scenario: 手动揭示先于 retry
- **WHEN** 消费端在同一 `recoverable` 请求上同时提供手动揭示与 retry 两个动作
- **THEN** UI 层 MUST 以互斥方式呈现（见 DrawStateBadge/消费端约定），写操作钩子本身不绑定二者顺序但提供独立入口

### Requirement: 开奖状态徽章组件

通用层 SHALL 提供 `DrawStateBadge` 组件，渲染 `pending` / `drawing` / `requested` / `recoverable` / `drawn` / `unknown` 各态的视觉徽章。组件 SHALL 接受可选的 `labels` 映射用于本地化标签；未传 `labels` 时 MUST 回退到内置 `DEFAULT_LABELS`（含新增的 `pending`/`drawing` 默认标签），以保证既有消费端（如 scratchcard `DrawProgress`）与既有单测在不传 `labels` 时行为不变。

#### Scenario: 渲染对应状态
- **WHEN** 以某一状态值渲染 `DrawStateBadge`
- **THEN** 显示与该状态对应的标签/样式 chip

#### Scenario: 未传 labels 回退默认（向后兼容）
- **WHEN** 消费端不传 `labels`（如 `DrawProgress`）以 `requested`/`recoverable`/`drawn` 渲染
- **THEN** 使用内置 `DEFAULT_LABELS`，视觉与文案与本 change 前一致

#### Scenario: 传 labels 本地化
- **WHEN** 消费端传入本地化 `labels`（如彩票 my-tickets 传 `statusPending`/`statusDrawing`/`statusDrawn`）
- **THEN** 徽章按传入标签渲染

### Requirement: 不破坏现有 scratchcard 主线

本 change SHALL 只新增公共目录文件，MUST NOT 修改或删除 `src/app/launch/scratchcard/` 下任何现有文件。

#### Scenario: scratchcard 现状不受影响
- **WHEN** 本 change 合并后运行 scratchcard 现有单测
- **THEN** 全部通过，scratchcard 运行路径未改变

