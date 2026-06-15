## 1. 地址与付奖钩子

- [x] 1.1 address.json：每条链 contracts 下加 `ScratchCardPrizePoolContractAddress`；31337 = 现有 `PrizePoolContractAddress` 值（0xe41cD…），其余链留 ""
- [x] 1.2 新增 `hooks/contracts/ScratchCardPrizePool.js`：用 `ScratchCardPrizePool.json` + `ScratchCardPrizePoolContractAddress`（回退 `PrizePoolContractAddress`），导出 `claimPayout()` / `pendingPayoutOf(user)` / `getPrizePool(tokenId)`（均无 isEth）

## 2. 清理 ScratchCard 合约钩子脱节调用

- [x] 2.1 `hooks/contracts/ScratchCard.js`：删除 `claimTimedOutDraw` / `claimFailedDraw` / `claimPayout(isEth)` / `pendingPayoutOf(isEth)` / `pendingPayoutCoinOf(isEth)`；保留 draw/buyAndDraw/buyAndDrawWithSign/pendingDraw/getRequest/getEntropyFee/entropyTimeout/stopCard 等

## 3. 采纳通用层（薄封装）

- [x] 3.1 `scratchcard/hooks/useDrawWatcher.js` 改为调用 `@/launch/hooks/useDrawWatcher`，注入 `{contractAddress:ScratchCard, abi, storagePrefix:'scratchcard:pending:', entropyAddress, entropyProvider}`，对外形状不变
- [x] 3.2 `scratchcard/hooks/useEntropyFee.js` 改为调用 `@/launch/hooks/useEntropyFee`，注入 ScratchCard 地址/abi（feeFn='getEntropyFee'）

## 4. 恢复 UI（mine + DrawProgress）

- [x] 4.1 `scratchcard/mine/page.js`：draw/buyAndDraw 成功后用通用 `drawReceipt.persistPendingFromReceipt`（eventName='ScratchCardDrawRequested'，写入 `userRandomNumber`(从 draw meta) + `entropyProvider`(useAddress)）
- [x] 4.2 `scratchcard/mine/page.js`：pending 标签用 `useDrawActions` 接 `reveal`/`retry`/`claimPayout`；删除 `onClaimTimedOut`/`onClaimFailed` 处理；payout 标签改用 `useScratchCardPrizePool`（去 isEth）
- [x] 4.3 `scratchcard/components/DrawProgress.jsx`：删除 `failed-claimable`/`timed-out-claimable`/`*-claimed` 分支与 claim 按钮；接 `DrawStateBadge`；recoverable 态渲染「手动揭示 / 重新抽奖」互斥按钮 + 二次确认
- [x] 4.4 `scratchcard/components/PendingDrawList.jsx`：props 从 `onClaimTimedOut/onClaimFailed` 改为 `onReveal/onRetry/onClaimPayout`

## 5. 测试与验收

- [x] 5.1 scratchcard 既有 lib 单测全绿（不破坏）
- [x] 5.2 新增 `useScratchCardPrizePool` / 恢复 UI 接入测（mock 合约写：claimPayout 无参、retry 签名、reveal 走 manualReveal、互斥+二次确认）
- [x] 5.3 `pnpm test:run` 全套绿
- [x] 5.4 标注：`ScratchCard.json` 须从新 artifacts 重新同步以剔除 stale claim*/payout 条目（部署期任务，记入协调文档）
- [x] 5.5 `npx openspec validate async-draw-frontend-scratchcard --strict` 通过
