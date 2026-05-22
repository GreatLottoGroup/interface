# M2 执行记录

> 完成日期：2026-05-22
> 整体方案：[scratchcard-integration-plan.md](./scratchcard-integration-plan.md)
> 上一阶段：[m1-execution-notes.md](./m1-execution-notes.md)

## 完成项

### 1. ScratchCard 仓库 — 合约改动 + OpenSpec change

新增 OpenSpec change `scratchcard-m2-issuer-queries`（4 件套：proposal / design / specs / tasks），实施 §7.1 + §7.2：

- **§7.1.1 creator 枚举**：`IScratchCardNFT.balanceOfCardsByCreator(creator)` / `tokenOfCreatorByIndex(creator, index)`，由 `_creatorCards[creator]` 数组支撑；`createCard` push，`stopCard` 不删除（Stopped 卡保留在管理列表）。
- **§7.1.2 Card struct 扩展**：末尾追加 `uint256 totalSupply`（`getCard` 调用时即时计算 = `totalSupply(tokenId)`）+ `uint256 createdAt`（`createCard` 时写入，永不变）。
- **§7.1.3 批量查询**：新增 `struct CardOverview` 与 `getCardOverview(tokenId)` / `getCardOverviewBatch(tokenIds)`，单次 RPC 拿到 Card + prizePool + remaining + pending + awardRemaining。批量上限 `MAX_OVERVIEW_BATCH = 32`，超出 revert `ErrorBatchTooLarge`。
- **§7.1.4 stopCard 守卫**：入口检查 `card.isPaused == true`，否则 revert `IScratchCardNFT.ErrorCardNotPaused`。业务流程线性化为 Active → Paused → Stopped。
- **§7.2 indexed 事件**：`ScratchCardCreated(creator idx, tokenId idx, totalBonus)` / `ScratchCardMinted(tokenId idx, buyer idx, quantity)` / `ScratchCardDrawn(tokenId idx, owner idx, quantity, bonus)` / `ScratchCardStopped(tokenId idx)`。
- **§7.2 pendingPayoutCoinOf**：新增 `pendingPayoutCoinOf(user, isEth) returns (address)`，与 `pendingPayoutOf` 配对返回币种。
- **顺手修复 pre-existing bug**：`ScratchCardNFT.pauseCard` / `unpauseCard` / `stopCard` 此前用 `Card memory card = ...` 修改 memory 副本不持久化，已改为 `Card storage card`。bug 自部署以来一直存在，只是没有测试覆盖暂停 / 停止状态导致没暴露出来。

**测试**：[test/runTest/M2Features.test.js](../../ScratchCard/test/runTest/M2Features.test.js) 24 用例 + [test/runTest/ScratchCard.test.js](../../ScratchCard/test/runTest/ScratchCard.test.js) 加 1 个用例（共 18 个），跟 [test/runTest/DrawAlgo.test.js](../../ScratchCard/test/runTest/DrawAlgo.test.js) 13 个加起来 **55 / 55 全绿**。

**合约大小**：`ScratchCard ≈ 21.7 KiB`（+1.4），`ScratchCardNFT ≈ 11.4 KiB`（+0.5），均 < 24 KiB EIP-170 上限。

**ScratchCard 仓库提交**：[de7eb1a](../../ScratchCard) "Establish ScratchCard baseline + M2 issuer queries & guards"。这一个 commit 同时纳入 baseline（合约 + draw-logic + 既有 OpenSpec change）+ M2 改动 —— 因为仓库自 Initial commit 起几乎所有项目代码都未提交过，无法干净切片。**未 push**。

### 2. ABI 同步到 interface 仓库

- [src/app/abi/ScratchCard.json](../src/app/abi/ScratchCard.json) — 100 entries（含 indexed 事件 + CardOverview struct + 3 个新 view + ErrorBatchTooLarge）
- [src/app/abi/ScratchCardNFT.json](../src/app/abi/ScratchCardNFT.json) — 78 entries（含 Card struct 扩展字段 + 2 个 creator 枚举 view + ErrorCardNotPaused）

ABI 是从 hardhat artifact 抽出 `.abi` 数组写为 JSON top-level array，与既有 `@/abi/*.json` 的格式约定一致。

### 3. interface — 库 / hooks / 组件 / 页面

#### lib（37 个 vitest 用例）

- [src/app/launch/scratchcard/lib/awards.js](../src/app/launch/scratchcard/lib/awards.js)：`MAX_AWARD_TIERS = 32` / `normalizeAwards` / `validateAwards`（错误码与 `AwardUtils.sol` 1:1 对齐）/ `getTotalBonus` / `calcStats`（tiers / emptyCount / overallWinRate / rtp / grossMargin / netMargin / upfrontCost）。**测试要求与合约对齐：测试改 1 处 = 合约改 1 处**。
- [src/app/launch/scratchcard/lib/userRandom.js](../src/app/launch/scratchcard/lib/userRandom.js)：`generateUserRandomNumber()` 返回 32-byte CSPRNG hex，自动避免全 0；`isValidUserRandomNumber(hex)` 校验。
- [src/app/launch/scratchcard/lib/cardArt.js](../src/app/launch/scratchcard/lib/cardArt.js)：`deriveSeedFromCard({ name, description, payToken, chainId, tokenId })` keccak 派生；`resolveCardSeed(card, chainId)` 解析 `Card.image` 协议（`""` → derived；`"v1:<hex>"` → explicit）；`paletteFromSeed` / `motifsFromSeed`（LCG，纯函数）；`composeCardArt` 一站式入口。

#### hooks/contracts

- [src/app/launch/hooks/contracts/ScratchCard.js](../src/app/launch/hooks/contracts/ScratchCard.js)：所有 read（含 M2 新增 `getCardOverview` / `getCardOverviewBatch` / `pendingPayoutCoinOf`）+ write（`issueScratchCard` / `WithSign` 走 EIP-2612 permit、`buyScratchCard` / `WithSign`、`draw` / `buyAndDraw` 自动注入 CSPRNG random + 1.2× entropy fee buffer、`claimTimedOutDraw` / `claimFailedDraw` / `claimPayout`、`stopCard`）。
- [src/app/launch/hooks/contracts/ScratchCardNFT.js](../src/app/launch/hooks/contracts/ScratchCardNFT.js)：所有枚举（含 M2 `balanceOfCardsByCreator` / `tokenOfCreatorByIndex` 与便捷封装 `listCreatorCardIds(creator)` 自动 chunk + `Promise.all`）+ creator-only writes（`pauseCard` / `unpauseCard`）。

#### 共享 components

- [src/app/launch/scratchcard/components/AwardEditor.jsx](../src/app/launch/scratchcard/components/AwardEditor.jsx) — 行编辑（增删 + 实时校验显示、Empty count 派生、最大 32 tiers）
- [src/app/launch/scratchcard/components/ProbabilityTable.jsx](../src/app/launch/scratchcard/components/ProbabilityTable.jsx) — 双模（issuer-preview 仅 initial 列；buyer-detail 加 live remaining + live %）
- [src/app/launch/scratchcard/components/ProfitSummary.jsx](../src/app/launch/scratchcard/components/ProfitSummary.jsx) — RTP / margin 矩阵（净利率扣 10% 分润）
- [src/app/launch/scratchcard/components/CardArtwork.jsx](../src/app/launch/scratchcard/components/CardArtwork.jsx) — 确定性 SVG（gradient 背景 + guilloché 同心圆 + foil sheen + 2 motif badges + scratch-here 占位）。MVP 视觉骨架，M4 抛光。
- [src/app/launch/scratchcard/components/CardStatusBadge.jsx](../src/app/launch/scratchcard/components/CardStatusBadge.jsx) — Active/Paused/Stopped 圆点徽章 + `getCardStatus(card)` 助手

#### pages（M2 范围 = 发行人侧）

- [src/app/launch/scratchcard/issue/page.js](../src/app/launch/scratchcard/issue/page.js) — 5 步骤 wizard（Basic info / Awards / Preview / Card design / Confirm）
- [src/app/launch/scratchcard/manage/page.js](../src/app/launch/scratchcard/manage/page.js) — 创建者卡片网格列表（用 `listCreatorCardIds` + `getCardOverviewBatch` 双层调用，自动 chunk 32 / 批）
- [src/app/launch/scratchcard/manage/detail/page.js](../src/app/launch/scratchcard/manage/detail/page.js) — 单卡详情 + Pause / Unpause / Stop 按钮（带 stopBlocker 计算 + tooltip）

### 4. 验证

- `pnpm test:run`：**88 / 88 通过** ✓（47 既有 + 41 新增 M2）
- `pnpm next build`：**通过** ✓
  - 新路由：`/launch/scratchcard/issue`（9.09 KB）/ `/manage`（3.86 KB）/ `/manage/detail`（7.86 KB）
  - 全静态导出（`output: 'export'`）

### 5. 顺手修复

- [src/app/launch/components/transactionBar.js](../src/app/launch/components/transactionBar.js)：`<Wrapper>` JSX 闭合 bug 修复 + map 加 `return ()` 包裹（你 M1 后未提交编辑遗留的 syntax bug，原本阻塞 build）

## 关键约束 / 设计决策

### a. 静态导出 + 动态 URL

Next.js 配置 `output: 'export'`，dynamic route `[tokenId]` 不能用（需 `generateStaticParams()` 但 tokenId 是运行时的）。**所有 per-card 详情页改用 query string**：`/launch/scratchcard/manage/detail/?tokenId=N`。M3 的购买详情页应该沿用同一约定（如 `/launch/scratchcard/card/?tokenId=N`）。

### b. 卡面 SVG 协议

合约 `IssueParam.image` 字段 MVP 永远写 `""` —— 前端从 `name + description + payToken + chainId + tokenId` 派生种子即时渲染。**不上链、不上 IPFS、不上图床**。`v1:<seedHex>` 协议在 lib 中已支持解析，发行人微调配色的功能后续如有需要再开放。

### c. ABI 同步是手工步骤

合约改动后必须手动跑这条命令把 ABI 推到 interface：

```bash
node -e "
const fs = require('fs');
const path = require('path');
const dst = '/Users/tongren/Documents/github/GreatLottoGroup/interface/src/app/abi';
for (const name of ['ScratchCard', 'ScratchCardNFT']) {
  const src = require(path.join(process.cwd(), 'artifacts/contracts', name + '.sol', name + '.json'));
  fs.writeFileSync(path.join(dst, name + '.json'), JSON.stringify(src.abi, null, 2));
  console.log(name + ': ' + src.abi.length + ' entries');
}
"
```

### d. 4 条线上链 address.json 仍空

`ignition/parameters/<network>.json` 与 `interface/src/app/launch/address.json` 的 4 个新链桶（42161 / 421614 / 8453 / 84532）所有合约 / payToken / entropy 地址仍是空字符串。页面在 `!ScratchCardContractAddress` 时显示"contract not configured"兜底，不会崩。**部署后必须回填。**

### e. M2 没有 commit interface 仓库

interface 仓库当前有大量未暂存改动（M1 + M2 各种 page.js / lib / hooks）。用户决定先不 commit。下个会话开始前，建议先 commit / stash 当前状态，避免被破坏。

## 给下个会话（M3）的启动指引

### 必读文档

1. [interface/doc/scratchcard-integration-plan.md](./scratchcard-integration-plan.md) §6（购买人功能）+ §9.3（异步开奖状态机）
2. [interface/doc/m1-execution-notes.md](./m1-execution-notes.md)（M1 范围）+ 本文（M2 范围）
3. ScratchCard 仓库 [doc/draw-logic-design.md](../../ScratchCard/doc/draw-logic-design.md) v3.2 — 异步开奖两阶段细节
4. ScratchCard 仓库 [openspec/changes/implement-draw-logic-with-pyth-entropy/](../../ScratchCard/openspec/changes/implement-draw-logic-with-pyth-entropy/) design.md — 超时 / 失败 / 兜底兑付分支
5. [openspec/changes/scratchcard-m2-issuer-queries/](../../ScratchCard/openspec/changes/scratchcard-m2-issuer-queries/) — 本次合约改动

### M3 任务清单（按 plan §10 M3 估约 1 周）

#### 6.1 浏览页 `/launch/scratchcard/explore`
- 网格 / 列表两种视图
- 全卡枚举：`tokenByIndexOfCards` × N（或考虑用 `ScratchCardCreated` 事件 indexed creator topic 拉历史）
- 用 `getCardOverviewBatch` 批量取 overview
- 筛选：状态（默认 Active）/ payToken / 价格区间 / 最高奖金 / 综合中奖率
- 排序：新发行 / 价格 / 最高奖金 / 综合中奖率
- 复用 `<CardArtwork />`、`<CardStatusBadge />`

#### 6.2 单卡详情 + 购买 + 开奖 `/launch/scratchcard/card/?tokenId=N`
- 左卡面（`<CardArtwork />` + 后续刮开动效）
- 右操作面板：购买数量 / 立即开奖（buyAndDraw）/ 单买（buyScratchCard）
- 信息区：复用 `<ProbabilityTable />` 的 buyer-detail 模式（initial + live %）
- **核心异步状态机**：
  - submit tx → pending → poll：
    - `pendingDraw(seq).exists` + `entropy.getRequestV2(...).callbackStatus`（CALLBACK_FAILED / CALLBACK_NOT_STARTED）
    - 监听 `ScratchCardDrawn` 事件 → drawn 完成
    - `now > requestedAt + entropyTimeout` → timed-out
  - localStorage 持久化 sequenceNumber（`key = ${chainId}:${address}:${seq}`），重进自动恢复
- 揭奖动画：`<ScratchOverlay />` Canvas 蒙层 + 鼠标 / 触屏轨迹擦除（M4 抛光，MVP 可先用按钮触发）
- 已为 entropy fee 预留 1.2× buffer（在 `useScratchCard.draw` / `buyAndDraw` 中）

#### 6.3 我的页 `/launch/scratchcard/mine`
- 我的 cards：`tokenOfOwnerByIndexOfCards` × N + `getCard`
- 我的 tickets：`tokenOfOwnerByIndexOfTickets` × N + `getTicket`
- pending draws 列表：从 localStorage + 链上 `pendingDraw(seq)` 验证
- pending payouts：`pendingPayoutOf(user, isEth)` + `pendingPayoutCoinOf(user, isEth)` + `claimPayout(isEth)` 入口
- 超时 / 失败 sequence 的 claim 入口（`claimTimedOutDraw` / `claimFailedDraw`）

### M3 新建议的 hooks / components

```
src/app/launch/scratchcard/hooks/
├── useDrawWatcher.js          # localStorage 持久化 sequenceNumber + 轮询 pendingDraw + getRequestV2
├── useEntropyFee.js           # 缓存 fee 自动 refresh（每 10s 或交易前）
└── useCardArtSeed.js          # 内联 useMemo 即可，可能不需要独立 hook

src/app/launch/scratchcard/components/
├── ScratchOverlay.jsx         # Canvas 刮开动效（M4 范围，M3 用按钮 stub）
├── DrawProgress.jsx           # pending → success / failed / timed-out 三态进度
├── PendingDrawList.jsx        # mine 页的 pending draws 列表
└── EntropyFeeHint.jsx         # 显示 fee + buffer 说明
```

### 已经写好的实现细节（M3 别重复造）

- **CSPRNG userRandomNumber**：`useScratchCard.draw / buyAndDraw` 已经在 `opts.userRandomNumber` 缺省时调 `generateUserRandomNumber()`
- **fee buffer**：`useScratchCard` 内 `feeWithBuffer(fee) = fee + fee/5n`，已自动应用到 `draw / buyAndDraw` 的 `value`
- **WithSign permit**：`useScratchCard.buyScratchCardWithSign(buyParam, totalCost)` 走 `usePermit` EIP-2612，签名失败返回 false 不抛错
- **payCoin 复用**：`@/launch/lottery/issue/components/payCoin` 的 `usePayCoin(payCoin, setPayCoin)` 已被 issue 页用了，购买路径同样可以复用

### M3 浏览器手动走查清单（部署 + 回填地址后）

- [ ] `/launch/scratchcard/explore` 列表渲染、筛选可用、点击进入详情
- [ ] `/launch/scratchcard/card/?tokenId=N` 卡面 + 操作面板渲染
- [ ] 购买（buyScratchCard）成功，刷新后 mine 页有该卡
- [ ] 立即开奖（buyAndDraw）：tx 上链后页面显示 pending；MockEntropy 回调后揭奖
- [ ] 关闭浏览器再打开，pending 列表自动恢复
- [ ] 强制超时（治理 setEntropyTimeout 调到 60s）→ claimTimedOutDraw
- [ ] 强制失败（callback OOG，修治理 callbackGasLimit 到极小值触发）→ claimFailedDraw
- [ ] pendingPayouts 兜底：用合约拒收 GLETH 的接收合约场景，触发 `_pendingPayouts` 记账，mine 页 claim payout
- [ ] explore 筛选只显示 Active 卡；Paused / Stopped 不在列表里
- [ ] 移动端 / 钱包链切换 / 多钱包账号 → localStorage key 不串

## 待办（不在 M2 范围）

- [ ] interface 仓库 commit：M1 残留 + M2 全部改动 + transactionBar.js bugfix
- [ ] ScratchCard 仓库 push origin/main（用户 explicitly 暂缓）
- [ ] 部署到 Base Sepolia / Arbitrum Sepolia 并 verify（含当日 Pyth 地址）
- [ ] 回填 4 个新链桶 address.json
- [ ] OpenSpec change `scratchcard-m2-issuer-queries` 归档（PR 合并时跑 `/opsx:archive`）
- [ ] M3 购买侧 + 异步开奖体验（约 1 周）
- [ ] M4 抛光 + i18n 7 语 + 落地页双产品介绍（约 3-5 天）
