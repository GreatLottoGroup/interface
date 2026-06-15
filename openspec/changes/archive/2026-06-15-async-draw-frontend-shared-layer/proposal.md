## Why

合约层已把刮刮卡与彩票的异步开奖语义统一抽象进 `@greatlotto/infrastructure` 的 `EntropyConsumerBase`（`requestRandomness` → Pyth 回调；推进仅靠 `retryRequest`；付奖兜底 `claimPayout`）。但前端仍是两套各自为政的实现，且 scratchcard 前端已停留在旧的 `claimTimedOutDraw`/`claimFailedDraw` 退款模型上——与现合约脱节。需要先建一套与产品无关的通用异步开奖前端层，作为后续 scratchcard 再对齐（C2）与彩票改造（C4）的共同地基。

本 change 是跨仓主题 `2026Q2-async-draw-frontend` 的第一步（C1），只建地基、不碰任何业务页，确保不破坏现有 scratchcard 主线。

## What Changes

- 新增产品无关的异步开奖通用层，落 `src/app/launch/{hooks,lib,components}/`：
  - `lib/userRandom.js`：CSPRNG 生成/校验 `userRandomNumber`（**保留**，合约现强制非零）
  - `lib/pendingDraws.js`：localStorage 持久化；`storagePrefix` 参数化；entry 含 `userRandomNumber` 并**新增 `entropyProvider` 快照**字段（供手动揭示按请求时 provider 查询）
  - `lib/drawReceipt.js`：从 receipt 解析 `sequenceNumber`，**事件名参数化**
  - `lib/manualReveal.js`：**新增**——fortuna revelation 拉取 + `revealWithCallback` 调用封装 + gas 模拟升档；fortuna URL 与 pythChainId 映射做成受管常量
  - `hooks/useEntropyFee.js`：无参 `entropyFee()` 费用查询 + 缓存 + buffer
  - `hooks/useDrawWatcher.js`：对齐**新状态机**（`requested` → `recoverable`[超时|`CALLBACK_FAILED`] → `drawn`），**删除旧 claim 退款态**分类
  - `hooks/useDrawActions.js`：**新增**——薄封装 `requestDraw`/`retryRequest`/手动揭示/`claimPayout`，由消费端注入合约地址+abi+fn 名映射
  - `components/DrawStateBadge.js`：**新增**——渲染 `requested`/`recoverable`/`drawn` chip
- 全部新模块附 vitest 单测，绿灯。
- **非破坏**：scratchcard 现有目录文件本 change **不动**（C2 再迁），互不影响；本 change 只新增公共目录文件。

## Capabilities

### New Capabilities
- `async-draw-shared-layer`: 与产品无关的异步开奖前端通用层——状态机分类、entropy 费用查询、pending 持久化、userRandom 生成、receipt 解析、手动揭示恢复封装、统一写操作钩子、状态徽章组件。

### Modified Capabilities
<!-- 无：本 change 不修改任何既有 capability 的需求；scratchcard/lottery 业务页在 C2/C4 处理 -->

## Impact

- **新增代码**：`src/app/launch/hooks/{useEntropyFee,useDrawWatcher,useDrawActions}.js`、`src/app/launch/lib/{userRandom,pendingDraws,drawReceipt,manualReveal}.js`、`src/app/launch/components/DrawStateBadge.js` 及各自 `__tests__`。
- **依赖**：viem（`getLogs`/`multicall`/`eth_call` 模拟）、wagmi、现有 `IEntropyV2.json` ABI；新增对 fortuna revelation HTTP 端点的运行时调用（仅恢复路径触发）。
- **下游**：C2（scratchcard 再对齐）、C4（彩票改造）将消费本层；本 change 是二者硬前置。
- **不影响**：现有 scratchcard 运行路径、合约、其他子页。
