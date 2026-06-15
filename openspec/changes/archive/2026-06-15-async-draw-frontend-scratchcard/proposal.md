## Why

ScratchCard 合约已迁到 `EntropyConsumerBase`（`retryRequest` 推进、`claimPayout` 兜底）并把奖池分离为独立部署的 `PrizePool`。但 ScratchCard 前端仍调用合约已删除的 `claimTimedOutDraw`/`claimFailedDraw`，且付奖/查询仍按"单合约 + isEth"旧形态打到 ScratchCard 而非独立 PrizePool——前端已与合约脱节，恢复路径点击即 revert。

C2（跨仓主题 `2026Q2-async-draw-frontend` 第二步）把 scratchcard 前端迁到 C1 的通用层并修复这两处脱节。scratchcard 是通用层的第一个验证消费端。

## What Changes

- **退款→重试（核心修复）**：删除前端对 `claimTimedOutDraw`/`claimFailedDraw` 的调用与 `failed-claimable`/`timed-out-claimable`/`*-claimed` 状态分支；`recoverable` 态改为「手动揭示（免新 fee）」+「重新抽奖 `retryRequest`」两个**互斥**按钮（点 retry 前二次确认）。
- **资金接口迁独立 PrizePool**：新增 `useScratchCardPrizePool` 钩子，`claimPayout()` / `pendingPayoutOf(user)` / `getPrizePool(tokenId)` 打到独立 PrizePool 地址，**去掉 `isEth`**（单一币种 GLC）。
- **地址 key 区分**：address.json 新增 `ScratchCardPrizePoolContractAddress`（与彩票 `PrizePoolContractAddress` 区分，避免 C4 接入彩票时混淆；31337 取现有 scratchcard PrizePool 值）。
- **采纳通用层**：scratchcard `hooks/{useDrawWatcher,useEntropyFee}.js` 改为对通用层的薄封装（注入 ScratchCard 地址/ABI/`storagePrefix='scratchcard:pending:'`/entropy 配置）；draw 持久化改用通用 `drawReceipt`，**写入 `userRandomNumber` + `entropyProvider`**（手动揭示所需）。
- **清理脱节调用**：`hooks/contracts/ScratchCard.js` 删除 `claimTimedOutDraw`/`claimFailedDraw`/`claimPayout(isEth)`/`pendingPayoutOf(isEth)`/`pendingPayoutCoinOf(isEth)`。
- **DrawProgress UI**：删除 claim 退款分支，接入 `DrawStateBadge` + 互斥恢复按钮。
- **ABI 同步**（标注）：`ScratchCard.json` 含 stale 的 claim*/payout 条目，须从新 artifacts 重新同步；本 change 不再调用它们。

## Capabilities

### New Capabilities
- `scratchcard-draw-recovery`: scratchcard 异步开奖的前端恢复闭环（对齐 EntropyConsumerBase：retry + 手动揭示 + 独立 PrizePool 付奖兜底）。

### Modified Capabilities
<!-- 无既有 capability spec 需改需求；本仓 openspec 尚无 specs/ -->

## Impact

- **改**：`src/app/launch/hooks/contracts/ScratchCard.js`、`src/app/launch/scratchcard/hooks/{useDrawWatcher,useEntropyFee}.js`、`src/app/launch/scratchcard/mine/page.js`、`src/app/launch/scratchcard/components/{DrawProgress,PendingDrawList}.jsx`。
- **新增**：`src/app/launch/hooks/contracts/ScratchCardPrizePool.js`、address.json 的 `ScratchCardPrizePoolContractAddress` 键。
- **依赖**：C1 通用层（硬前置，已实现）。
- **不影响合约**（零改动）；不影响彩票（C4）。
