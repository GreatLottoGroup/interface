## 1. 同步 ABI（✅ 用户已完成 — 本地部署 + ABI 同步 2026-07-06）

- [x] 1.1 `src/app/abi/ScratchCard.json` 已含 `getCardOverviewsByStatus` + `CardStatusFilter`
- [x] 1.2 `src/app/abi/ScratchCardNFT.json` 已含 `totalCards` / `cardByIndex` / `cardStatusByIndex`，旧 `totalSupplyOfCards` / `tokenByIndexOfCards` 已去
- [x] 1.3 本地部署（chain-31337）+ ABI 同步已跑（`deploy-local-and-sync`）

## 2. hooks/contracts/ScratchCard.js — 新增按状态分页读

- [x] 2.1 加 `getCardOverviewsByStatus(status, cursor, limit)`：走 `cachedRead('getCardOverviewsByStatus', [status, cursor, limit])`，解构返回 `{ result, nextCursor }`
- [x] 2.2 加便捷 `listCardOverviewsByStatus(status)`：循环翻页累计全集，终止**仅**依据 `nextCursor <= cursor`（design D1），`limit` 固定 20；`total==0` 返回 `[]`
- [x] 2.3 两个 helper 加入 hook 的 reads 导出；NatSpec/注释写清「返回条数 < limit（含 0）不代表结束，只看 nextCursor」（并加导出 `CardStatusFilter` 枚举镜像）

## 3. hooks/contracts/ScratchCardNFT.js — 改名

- [x] 3.1 `totalSupplyOfCards` → `totalCards`（`cachedRead('totalCards')`）
- [x] 3.2 `tokenByIndexOfCards(index)` → `cardByIndex(index)`（`cachedRead('cardByIndex', [index])`）
- [x] 3.3 更新 return 导出中的两个方法名 + 相关注释（「global enumeration」段语义改为「所有已 create 卡」）

## 4. buy-card explore 页接入按状态分页

- [x] 4.1 `refresh()` 数据源改为 `await listCardOverviewsByStatus(Active)` 拿全集（`CardStatusFilter.Active = 1`），删 `totalSupplyOfCards` + `chunkedAll(tokenByIndex)` + `chunkedAll(getCardOverviewBatch)` 三段管线
- [x] 4.2 SVG 批量拉取保留：按 overviews 的 `card.tokenId` 走 `chunkedAll(ids, RPC_CONCURRENCY, getNftSVG)`
- [x] 4.3 移除冗余客户端 `filter(status==='active')`（design D4）；`sorted` 直接吃 `enriched`（并删因此变不可达的 `noMatch` 分支）
- [x] 4.4 更新 hook 解构（`useScratchCard()` 取 `listCardOverviewsByStatus`；`useScratchCardNFT()` 不再取 `totalSupplyOfCards`/`tokenByIndexOfCards`）+ `useCallback` 依赖数组 + 顶部注释（MVP enumeration 说明改为按状态分页）；删无用的 `BATCH_SIZE` 常量
- [x] 4.5 全局排序仍翻完全集后排（design D3）；newest/price/top-prize/win-rate 四档不回归

## 5. management scratchcardAdmin — 全局按状态（design D6）

- [x] 5.1 `load()` 改为全局两趟：`Promise.all([listCardOverviewsByStatus(Paused), listCardOverviewsByStatus(Stopped)])` 拼接（`CardStatusFilter.Paused=2` / `Stopped=3`），删 `balanceOfCardsByCreator` + `chunkedAll(tokenOfCreatorByIndex)` + `getCardOverviewBatch` 三段 by-creator 管线
- [x] 5.2 去掉必填 creator 地址输入（`creatorEl` / `isAddress` 门 / `creatorPlaceholder`+`loadCreator`）；改为进页自动全局加载 + `Card.reload` 手动刷新
- [x] 5.3 更新 hook 解构：`useScratchCard()` 取 `listCardOverviewsByStatus`；不再取 `getCardOverviewBatch`/`balanceOfCardsByCreator`/`tokenOfCreatorByIndex`；行映射（id/name/status/remaining/supply/price/createdAt）与列表列不变
- [x] 5.4 `Management.scratchcardAdmin` i18n：删已无用的 `creatorPlaceholder`/`loadCreator` 键（7 语言）；`title`/`empty` 全局语义仍适用无需改文案
- [x] 5.5 组件注释更新（「按 CREATOR 列出」→「全局按状态列出全平台暂停/停止卡」）

## 6. 单测

- [x] 6.1 `hooks/contracts/__tests__/ScratchCardNFT.test.jsx`：`totalSupplyOfCards`/`tokenByIndexOfCards` 两条断言改为 `totalCards`/`cardByIndex`
- [x] 6.2 `ScratchCard` hook 单测补 `getCardOverviewsByStatus`（targets ScratchCard 地址 + 传参 `[status, cursor, limit]` + 返回形）与 `listCardOverviewsByStatus`（多页拼回全集、稀疏空页不提前收尾、`total==0` 返回 `[]`）+ `CardStatusFilter` 枚举断言
- [x] 6.3 scratchcardAdmin / buy-card 无专用组件测试 → N/A（仅 hook 层有单测）

## 7. 验证

- [x] 7.1 `pnpm test:run` 相关用例全绿（388 passed / 43 files）
- [x] 7.2 `pnpm build` 通过（exit 0，27 页静态导出；三处 `BATCH_SIZE` 均为 20 无需改动；仅剩与本 change 无关的既有 `Landing.channels.bullet*` MISSING_MESSAGE 警告）
- [ ] 7.3 本地联调（ABI/部署已就绪）：explore 按状态正确列卡（含未售出新卡）、管理面板全局列出暂停/停止卡、翻页无缺漏、manage-cards 不回归

## 8. 评审门

- [x] 8.1 `openspec validate scratchcard-status-paged-catalog --strict` 通过
- [x] 8.2 方案 review（`/flow-review-spec`）→ **approved**（初审 needs-revision D2 → REMOVED+ADDED 拆分修订 → 复核 approved，见 review.md）
- [x] 8.3 代码 review（`/code-review` high，2 轮：正确性 0 bug + 清理项分诊 1 有效 → 修 `listCardOverviewsByStatus` 终止改 `BigInt(nextCursor)` 大声失败 → 复审 `[]` 无回归；50/50 hook 单测绿 + `pnpm build` 通过）
- [ ] 8.4 归档：`openspec archive scratchcard-status-paged-catalog` 后核对 `admin-console-ui` baseline 无遗留「管理暂停/停止卡视图（按 creator）」孤儿 requirement（REMOVED 已生效、ADDED 全局版就位）；合约 change `card-status-paged-query` 与本 change 同步归档；删跨仓协调文档 `2026Q2-card-status-query.md`
