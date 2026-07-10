## Why

合约 change [`creator-earnings-withdraw-contract`](../../../../ScratchCard/openspec/changes/creator-earnings-withdraw-contract/) 把刮刮卡创建者分成从「买卡即时 push」改为 **pull payment**：按 `tokenId` 记账（对标 SalesChannel），创建者主动 `withdrawCreator(tokenId)` 提取。这打穿了 interface 消费的 `ScratchCardPrizePool` ABI，并要求前端提供创建者「查询分成 + 提取」入口与管理端「平台分成总额」视图。

interface 若不同步，创建者将无从查询/提取被留存的分成（历史教训见记忆 `interface-abi-drift-dao-benefit`：改合约接口后前端静默漂移）。本 change 是跨仓主题 [`2026Q3-creator-earnings-withdraw`](../../../../.claude-workspace/coordination/2026Q3-creator-earnings-withdraw.md) 的 interface 落地环——合约先行、interface 依赖其 artifacts，两侧不并行落地。

## What Changes

- **同步 ABI**：从合约 artifacts 重导出 `src/app/abi/ScratchCardPrizePool.json`（含 `withdrawCreator` + `creatorPendingOf/AccruedOf/WithdrawnOf` + `creatorTotalAccrued/Withdrawn` + `CreatorCredited`/`CreatorWithdrawn` 事件）。
- **hook** `hooks/contracts/ScratchCardPrizePool.js`：加 reads `creatorPendingOf/creatorAccruedOf/creatorWithdrawnOf(tokenId)` + `creatorTotalAccrued/creatorTotalWithdrawn()`；加 write `withdrawCreator(tokenId)`（成功后 `invalidateContractReads`）。返回续包 `useStableApi`（记忆 `interface-contract-hooks-usestableapi`）。
- **创建者视角 UI** · `scratchcard/manage-cards/detail/page.js`：新增「我的分成」区块（该卡 accrued/withdrawn/pending 三值，Metric 风格）+「提取」按钮 → `withdrawCreator(tokenId)`（`pending==0` disabled），仅 `card.creator == 账户` 时显示。加 `data-testid`：`creator-accrued`/`creator-withdrawn`/`creator-pending`。
- **（可选，nice-to-have）** `scratchcard/manage-cards/page.js` 列表：每卡「待提取」小字（本人卡各调 `creatorPendingOf`，有界并发 `chunkedAll`）；列表不放提取按钮。
- **管理端总额** · `management/components/scratchcardAdmin.js`：在暂停/停止卡表格上方加「创建者分成总览」面板——`creatorTotalAccrued`（累计入账）/ `creatorTotalWithdrawn`（累计已提）/ 二者差（当前滞留待提），只读（2 个全局 getter）。
- **i18n**：`ScratchCard.manage.*`（或新 `ScratchCard.earnings.*`）+ `Management.scratchcardAdmin.*` 文案补齐 **7 语言**（en / zh-CN / zh-HK / ja / pt / fr / es）。
- **单测**：`hooks/contracts/__tests__/ScratchCardPrizePool.test.jsx` 补 creator 系列 reads/write 用例。
- **e2e**：新增 `e2e/NN-scratch-creator-withdraw.spec.js`（对标 `04-lottery-channel-withdraw`）：1:1 守恒 + 显示文本断言；`e2e/helpers/scratchcard.js` 加 `readCreatorPending/Withdrawn`。

## Capabilities

### New Capabilities
- `scratchcard-creator-earnings-ui`: 创建者在 manage-cards 详情页查询单卡分成（累计入账 / 累计已提 / 待提取）并单卡提取（`withdrawCreator`）；`ScratchCardPrizePool` hook 暴露对应 reads/write。

### Modified Capabilities
- `admin-console-ui`: 管理 `scratchcard` 子路由新增「创建者分成总览」只读面板（平台 `creatorTotalAccrued` / `creatorTotalWithdrawn` / 当前滞留）。

## Impact

- **interface（唯一改动仓）**：
  - `src/app/abi/ScratchCardPrizePool.json`（重导出）
  - `src/app/launch/hooks/contracts/ScratchCardPrizePool.js`（+5 reads / +1 write）
  - `src/app/launch/scratchcard/manage-cards/detail/page.js`（我的分成 + 提取）
  - `src/app/launch/scratchcard/manage-cards/page.js`（可选：待提取徽标）
  - `src/app/launch/management/components/scratchcardAdmin.js`（总额面板）
  - `messages/{en,zh-CN,zh-HK,ja,pt,fr,es}.json`（7 语言）
  - `src/app/launch/hooks/contracts/__tests__/ScratchCardPrizePool.test.jsx`
  - `e2e/NN-scratch-creator-withdraw.spec.js` + `e2e/helpers/scratchcard.js`
- **不受影响**：`claimPayout`（付奖兜底，另一路径）、buy/draw 流程、渠道/金库 UI。
- **前置**：合约 change `creator-earnings-withdraw-contract` 已实现、artifacts 就绪、本地部署（chain-31337）。
- **金额单位**：账本是 wei，显示用 `formatAmount(amt, GreatCoinDecimals=18)`（**勿用** `formatWholeToken`——记忆 `interface-scratchcard-whole-token-vs-wei-display`）。
- **verify**：`pnpm test:run` 相关用例、`pnpm build`（先 `rm -rf .next`）、`pnpm e2e` 新 spec 通过。
