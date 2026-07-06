## Why

合约 change [`card-status-paged-query`](../../../../ScratchCard/openspec/changes/card-status-paged-query/) 已实现并本地部署（chain-31337，artifacts 就绪），改动了 interface 消费的 ScratchCardNFT ABI 并新增了全局按状态分页查询能力：

- **改名（selector 破坏）**：`totalSupplyOfCards()` → `totalCards()`、`tokenByIndexOfCards(uint256)` → `cardByIndex(uint256)`。全局枚举登记点从 mint 挪到 create、永不移除，语义由「当前有已购未开奖余量的卡」变为「所有已 create 的卡」（含未售出 / 售罄 / 已停止）。
- **新增（非破坏）**：`ScratchCard.getCardOverviewsByStatus(CardStatusFilter status, uint256 cursor, uint256 limit)`、`IScratchCard.CardStatusFilter { All, Active, Paused, Stopped }` 枚举、`ScratchCardNFT.cardStatusByIndex(index)`。

interface 仍跑在旧 selector 上：`buy-card` explore 直接消费 `totalSupplyOfCards` / `tokenByIndexOfCards`，ABI 同步后旧 selector 即失效（历史教训见工作区记忆 `interface-abi-drift-dao-benefit`：改合约接口后前端静默漂移）。本 change 是跨仓主题 [`2026Q2-card-status-query`](../../../../.claude-workspace/coordination/2026Q2-card-status-query.md) 预留的 interface 落地环——合约先行、interface 依赖其 artifacts，两侧不并行落地避免 ABI 漂移。

## What Changes

- **同步 ABI（✅ 已完成）**：`src/app/abi/ScratchCard.json`（含 `getCardOverviewsByStatus` + `CardStatusFilter`）+ `src/app/abi/ScratchCardNFT.json`（`totalCards`/`cardByIndex`/`cardStatusByIndex`，旧名已去）已从 artifacts 重导出、本地部署完成（用户 2026-07-06 已做）。当前 hook/页面仍引旧 selector，即本 change 待落地的代码适配。
- **ScratchCardNFT hook**：`totalSupplyOfCards` / `tokenByIndexOfCards` → `totalCards` / `cardByIndex`（`buy-card` 是唯一直接消费方；`manage-cards` 走 `listCreatorCardIds` + `getCardOverviewBatch`，不消费这两个方法）。
- **ScratchCard hook**：新增 `getCardOverviewsByStatus(status, cursor, limit)`（返回 `{ result, nextCursor }`）+ 便捷 `listCardOverviewsByStatus(status)` 循环翻页至耗尽（仿 `listCreatorCardIds`，终止只看 `nextCursor`）。
- **buy-card explore**：从「`totalSupplyOfCards` + `tokenByIndexOfCards`×N + `getCardOverviewBatch` 分块 → 客户端 filter active」改为服务端 `getCardOverviewsByStatus(Active, …)` 分页拉取；顺带吸收语义修正（未售出新卡现出现、售罄仍 active 卡不再消失）。全局排序仍需翻完所有 Active 页后再排。
- **management 刮刮卡管理（scratchcardAdmin）**：从「按 creator 地址枚举 → 客户端筛 paused/stopped」改为**全局按状态**查询——`listCardOverviewsByStatus(Paused)` + `listCardOverviewsByStatus(Stopped)` 两趟服务端分页拼接，覆盖全平台所有已 create 的暂停/停止卡（不再局限单一 creator），去掉必填的 creator 地址输入。
- **单测**：`hooks/contracts/__tests__/ScratchCardNFT.test.jsx` 两条断言改名（`totalSupplyOfCards`/`tokenByIndexOfCards` → `totalCards`/`cardByIndex`）；`ScratchCard.test.jsx`（若有）补 `getCardOverviewsByStatus`/`listCardOverviewsByStatus` 用例。
- **verify**：`pnpm test:run` 相关用例、`pnpm build` 通过（三处 `BATCH_SIZE` 现已为 20，与 `MAX_OVERVIEW_BATCH` 对齐，构建时顺带确认，无需改动）。

## Capabilities

### New Capabilities
<!-- 无新增能力 spec：本 change 修改既有 explore 目录能力的数据源与分页契约，不引入新能力。 -->

### Modified Capabilities
- `scratchcard-catalog-issue-ui`: Explore 目录数据源从「全量拉取 + 客户端筛选 active」改为服务端 `getCardOverviewsByStatus(Active, …)` 按状态分页；覆盖面扩至「所有已 create 的 Active 卡」（含未售出 / 售罄仍 active）；新增分页终止契约（仅依据 `nextCursor`，返回条数 < limit 不代表结束）。
- `admin-console-ui`: 管理 `scratchcard` 子路由从「按 creator 枚举 + 客户端筛 paused/stopped」改为**全局按状态**（`getCardOverviewsByStatus(Paused/Stopped, …)` 两趟分页），覆盖全平台暂停/停止卡，去 creator 必填输入。

## Impact

- **interface（唯一改动仓）**：
  - `src/app/abi/ScratchCard.json` / `src/app/abi/ScratchCardNFT.json`（✅ 已同步 + 本地部署）
  - `src/app/launch/hooks/contracts/ScratchCard.js`（+ `getCardOverviewsByStatus` / `listCardOverviewsByStatus`）
  - `src/app/launch/hooks/contracts/ScratchCardNFT.js`（改名 2 个 read helper + export）
  - `src/app/launch/scratchcard/buy-card/page.js`（explore 数据源重写）
  - `src/app/launch/management/components/scratchcardAdmin.js`（全局按状态重写，去 creator 输入）
  - `src/app/launch/hooks/contracts/__tests__/ScratchCardNFT.test.jsx`（2 条断言改名）
  - i18n：`Management.scratchcardAdmin` 文案（creator 输入去除后的标题/加载按钮/空态）7 语言微调
- **不受影响**：`manage-cards`（继续用 `listCreatorCardIds` + `getCardOverviewBatch`，其保留不动，天然按 creator=「我的卡」）；三处 `BATCH_SIZE` 现已为 20，无需改动。
- **前置（✅ 已就绪）**：合约 change `card-status-paged-query` 已实现、ABI 已同步、本地已部署（chain-31337）。
- **后续**：`pnpm build` + 本地联调验证 explore/管理面板按状态正确列卡、翻页无缺漏、manage-cards 不回归。
