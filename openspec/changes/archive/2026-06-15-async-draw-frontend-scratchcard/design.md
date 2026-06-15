## Context

C1 已落地通用异步开奖层。C2 把 scratchcard 前端迁上去并修两处与现合约的脱节：(1) 调用了已删除的 `claimTimedOutDraw`/`claimFailedDraw`；(2) 付奖/查询按"单合约 + isEth"旧形态打到 ScratchCard 而非独立 PrizePool。详见 `interface/doc/website-async-draw-renovation-plan.md` §2。

现状要点（探查 2026-06-14）：
- ScratchCard 合约：`draw(tokenId, quantity, userRandomNumber, deadline)`；`getRequest`/`pendingDraw(seq)` 均存在；`retryRequest` 继承自基类；发 `RequestFulfilled` 基类事件（通用 watcher 依赖）。
- 独立 PrizePool：`claimPayout()` 无参、`pendingPayoutOf(user)` 无 isEth、`getPrizePool(tokenId)`。
- 31337 `PrizePoolContractAddress`(0xe41cD…) 即 scratchcard 的 PrizePool。
- `ScratchCard.json` ABI 含 stale 的 claim*/payout 条目（合约已无）。

## Goals / Non-Goals

**Goals:** scratchcard 恢复路径对齐 retryRequest + 手动揭示；付奖打独立 PrizePool（去 isEth）；采纳 C1 通用层；持久化 userRandom+provider；既有单测不回归。

**Non-Goals:** 不改合约；不动彩票；不物理删除 scratchcard 旧 lib 文件（M9 收尾再删，本 change 让 watcher/fee 改走通用层即可）；不手改 ABI json（标注须从 artifacts 重新同步）。

## Decisions

### D1：scratchcard watcher/fee 改为对通用层的薄封装（注入式）
`scratchcard/hooks/useDrawWatcher.js` 内部调用 `@/launch/hooks/useDrawWatcher`，注入 `{contractAddress: ScratchCard, abi, storagePrefix:'scratchcard:pending:', entropyAddress, entropyProvider}`，对外保持 `{ watched, addPending, forget, reload, ... }` 形状不变，使 mine/page.js 调用面尽量少改。
- **替代**：纯 re-export（被否：通用 watcher 需注入配置，老的无参调用拿不到 scratchcard 地址）。

### D2：付奖独立钩子 `useScratchCardPrizePool`
新增 `hooks/contracts/ScratchCardPrizePool.js`，用 `ScratchCardPrizePool.json` + `ScratchCardPrizePoolContractAddress`，导出 `claimPayout()`/`pendingPayoutOf(user)`/`getPrizePool(tokenId)`。ScratchCard.js 中对应旧函数删除。
- **替代**：在 ScratchCard.js 里改地址（被否：职责不清，且 spender/payout 应显式指向 PrizePool）。

### D3：地址 key 引入 `ScratchCardPrizePoolContractAddress`
31337 取现有 `PrizePoolContractAddress` 值；其余链留空待部署。useAddress 自动透传（已 `...contracts`）。付奖钩子优先读专属 key，回退 `PrizePoolContractAddress` 以兼容当前本地环境。
- **理由**：C4 接入彩票后 `PrizePoolContractAddress` 可能指彩票池；scratchcard 需自己的 key（review 建议 #4）。

### D4：手动揭示走通用 `useDrawActions`
mine 页 recoverable 卡用 `useDrawActions({contractAddress:ScratchCard, abi, entropyAddress, entropyProvider, payoutAddress:ScratchCardPrizePool, payoutAbi})` 提供 `reveal`/`retry`/`claimPayout`。draw 持久化用通用 `drawReceipt.persistPendingFromReceipt`，事件名 `'ScratchCardDrawRequested'`，写入从 draw 返回 meta 拿到的 `userRandomNumber` 与 useAddress 的 `entropyProvider`。

## Risks / Trade-offs

- [stale ABI 仍含 claim*] → 不调用即可；标注 ABI 重新同步为部署期任务，避免手改生成物。
- [本地 PrizePoolContractAddress 与未来彩票池冲突] → 引入专属 key + 回退，C4 接入时彩票用自己的 key。
- [迁移破坏 scratchcard 主线] → 保持 mine/page 调用面形状；每步跑 scratchcard 既有单测 + 全套 vitest。
- [手动揭示在本地 31337 无 fortuna] → `toPythChainId(31337)=null`，reveal 抛明确错误，UI 提示走 retry（本地以 retry 验证）。

## Migration Plan
1. address.json 加 key；新增 PrizePool 钩子；ScratchCard.js 删脱节函数。
2. scratchcard watcher/fee 改薄封装；mine/page + DrawProgress 接入通用恢复 UI。
3. 跑 scratchcard 既有单测 + 全套 vitest 绿。
- **回滚**：恢复 ScratchCard.js 旧函数 + 旧 watcher 引用即可（但那是脱节态，仅应急）。

## Open Questions
- 无阻塞。fortuna 真实回调在测试网联调时实测（不阻塞本 change）。
