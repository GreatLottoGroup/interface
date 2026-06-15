## Context

合约层（`@greatlotto/infrastructure` 的 `EntropyConsumerBase`）已把刮刮卡与彩票的异步开奖统一为：`requestRandomness`（写 `_request[seq]`）→ Pyth 回调 `entropyCallback`（`if(!exists) return` 幂等 → `_onRequestFulfilled`）；推进仅靠 `retryRequest(oldSeq, newUserRandomNumber, deadline)`；付奖兜底 `claimPayout`。`userRandomNumber` 现为必填非零。

前端现状：scratchcard 已有一套可用但**已与新合约脱节**的异步开奖前端（仍调已删除的 `claimTimedOutDraw`/`claimFailedDraw`）；彩票前端还是旧的同步区块开奖 + 服务端缓存。本 change 抽出一套与产品无关的通用层作为 C2/C4 的地基。

完整方案见 `interface/doc/website-async-draw-renovation-plan.md` §1（通用层）、§4（手动揭示）。协调文档 `.claude-workspace/coordination/2026Q2-async-draw-frontend.md`。

## Goals / Non-Goals

**Goals:**
- 一套产品无关的异步开奖通用层（hooks/lib/components），语义严格对齐 `EntropyConsumerBase` 的新状态机。
- 包含手动揭示恢复封装（`revealWithCallback`，合约零改动）。
- 全模块 vitest 单测绿灯。
- 两步走兼容：本 change 不动 scratchcard 现有文件，互不影响。

**Non-Goals:**
- 不改任何业务页（scratchcard 迁移在 C2、彩票改造在 C4）。
- 不物理删除 scratchcard 旧文件（C2 改 re-export，收尾 M9 再删）。
- 不改合约、不新增合约 view（C3 处理彩票批量 view）。

## Decisions

### D1：通用层放 `launch/{hooks,lib,components}`，产品差异靠注入
hooks/lib 不内联任何产品专属合约地址/事件名/storage prefix，全部由消费端注入（`contractAddress`、`abi`、`eventNames`、`storagePrefix`、`feeFn`）。
- **理由**：合约层已统一语义，前端差异只剩"哪个地址、哪个事件名、哪个存储桶"，参数化即可消除两套实现的漂移。
- **替代**：每产品各写一套（被否，正是导致 scratchcard 脱节的根因）。

### D2：状态机收敛为 `requested/recoverable/drawn/unknown`，删除退款态
对齐合约——退款路径已被 `retryRequest` 取代。`recoverable` 子因 `timed-out`/`callback-failed` 仅用于文案，处置一致（先劝手动揭示、后 retry）。
- **理由**：合约里已无 claim 退款入口，前端保留退款态即 dead UI。
- **替代**：保留旧态做兼容（被否，会误导用户点到已不存在的合约函数）。

### D3：分类三遍扫描（沿用 scratchcard 已验证模式）
`useDrawWatcher` 每轮：① 批量 `getRequest(seq).exists`；② 对 `exists==true` 且未超时者查 Pyth `getRequestV2().callbackStatus`；③ 对 `exists==false` 者按事件配对确认 `drawn`。
- **理由**：scratchcard 现有 watcher 已用同款三遍法跑通，迁过来即可复用经验。

### D4：pending entry 增 `entropyProvider` 快照
请求成功即把当时的 `entropyProvider` 写入 entry。手动揭示按此快照查 fortuna，而非当前 provider。
- **理由**：owner 可能 `setEntropyProvider`，老 in-flight seq 仍绑定请求时 provider；fortuna 要按那个 provider 查。
- **替代**：用当前 provider（被否，provider 切换后老 seq 查不到 revelation）。

### D5：手动揭示按 Pyth SDK 命名 + 顺序由消费端 UI 保证互斥
`manualReveal` 用 `providerRevelation`（对齐 Pyth `revealWithCallback(provider, seq, userRandomNumber, providerRevelation)`）。lib 只提供能力，"先揭示后 retry"的互斥与二次确认由消费端（C2/C4）UI 负责（因为一旦 `retryRequest` delete 了 `_request[oldSeq]`，对 oldSeq 的揭示会被回调静默吞掉）。
- **理由**：lib 保持纯函数/无状态可测；顺序约束属交互层。

### D6：fortuna URL + pythChainId 映射作为受管常量
集中在 `lib/manualReveal.js` 顶部常量（`FORTUNA_BASE_URL`、`PYTH_CHAIN_ID_MAP`），并附单测锁定映射。
- **理由**：pythChainId ≠ EVM chainId，散落易错；受管常量+测试防回归。

## Risks / Trade-offs

- [抽离引入 bug，波及未来 scratchcard 迁移] → 本 change 只新增文件、不动 scratchcard；公共模块自带单测；C2 迁移时全程跑 scratchcard 单测。
- [fortuna 端点不可用 / 限流] → `fetchRevelation` 失败时 lib 返回明确错误，消费端降级提示走 `retryRequest`。
- [pythChainId 映射错配] → 受管常量 + 单测覆盖所有部署链（31337/8453/42161/84532/421614）。
- [gas 模拟仍 OOG] → 升档循环有上限；超限则提示用户走 retry。
- [localStorage 跨设备不同步导致 userRandom 丢失] → 已知限制；丢失则只能 retry（手动揭示需 userContribution），消费端文案明示。

## Migration Plan

1. 新增公共模块 + 单测，`pnpm test:run` 绿灯。
2. 合并（scratchcard 不受影响，因为未引用新层）。
3. 后续 C2 把 scratchcard 旧路径改为 re-export 新层；收尾 M9 物理删薄封装。
- **回滚**：本 change 纯新增，回滚即删除新增文件，无副作用。

## Open Questions

- 无阻塞项。fortuna 多 provider 历史 revelation 的可得性边界在 C2/C4 真实回调联调时再实测确认（不阻塞本层封装）。
