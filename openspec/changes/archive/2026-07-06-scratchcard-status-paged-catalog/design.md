# Design — scratchcard-status-paged-catalog

> interface 侧适配合约 change `card-status-paged-query`。合约方案沉淀见
> [ScratchCard/doc/card-status-query-design.md](../../../../ScratchCard/doc/card-status-query-design.md)。
> 本文只记 interface 侧的非显然决策。

## 合约契约回顾（消费方视角）

- `ScratchCard.getCardOverviewsByStatus(CardStatusFilter status, uint256 cursor, uint256 limit)`
  → `(CardOverview[] result, uint256 nextCursor)`。
  - `CardOverview = { card, prizePool, remainingCards, pendingCount, awardRemaining }`（与 `getCardOverviewBatch` 元素同形——explore 现有 `enriched` 映射读 `ov.card` / `ov.remainingCards` / `ov.prizePool`，无需改字段）。
  - `limit` 须 `1..20`（`MAX_OVERVIEW_BATCH`），否则 revert `ErrorBatchTooLarge`。
  - 单次扫描上限 `MAX_STATUS_SCAN_WINDOW = 256`：命中稀疏时**返回条数 < limit（含 0 条）并推进 `nextCursor`**。
  - `cursor >= total` → 返回 `([], total)`。
- `CardStatusFilter`：`All=0, Active=1, Paused=2, Stopped=3`。
- `ScratchCardNFT.totalCards()` / `cardByIndex(index)`：语义为「所有已 create 的卡」（create 登记、永不移除）。
- `ScratchCardNFT.cardStatusByIndex(index)`：热路径专用轻量 getter，前端目前无需直接消费（合约内部按状态扫描用）。

## D1 — 分页终止只看 `nextCursor`，不看 `result.length`

`listCardOverviewsByStatus(status)` 循环翻页累计全集，终止条件**仅**为游标不再推进；**绝不**用「本页返回 < limit」判断结束（稀疏命中会误判提前收尾、漏查后段卡）。契约保证 `cursor < total` 时 `nextCursor > cursor`（`i` 每轮至少 +1）；`cursor >= total` 时返回 `nextCursor == total <= cursor`，据此收敛：

```js
// 循环翻页至耗尽；终止仅依据 nextCursor 是否推进（design D1）。
const listCardOverviewsByStatus = async (status) => {
    const acc = []
    let cursor = 0n
    for (;;) {
        const [result, nextCursor] = await getCardOverviewsByStatus(status, cursor, 20n)
        if (result?.length) acc.push(...result)
        if (nextCursor <= cursor) break   // 到/过 total → 耗尽（空页 ≠ 结束，只看游标）
        cursor = nextCursor
    }
    return acc
}
```

- `total == 0`：首轮 `cursor(0) >= total(0)` → `([], 0)`，`0 <= 0` break，返回 `[]`。
- `getCardOverviewsByStatus` 薄封装：`const [result, nextCursor] = await cachedRead('getCardOverviewsByStatus', [status, cursor, limit]); return { result, nextCursor }`（返回对象形，翻页 helper 内解构；单点读走 60s 缓存即可，非强时效）。

## D2 — explore 用新查询直接取 CardOverview，删旧 by-index 管线

`getCardOverviewsByStatus` 已返回完整 `CardOverview[]`，故 explore 的
`totalSupplyOfCards()` + `chunkedAll(tokenByIndex)` + `chunkedAll(getCardOverviewBatch chunks)`
三段管线整体由 `listCardOverviewsByStatus(Active)` 一句替代。分页天然串行（每页依赖上页 `nextCursor`），原 `RPC_CONCURRENCY` 仅剩 SVG 批量拉取还用得到。

- 卡面 SVG：仍按 overviews 里的 `card.tokenId` 用 `chunkedAll(ids, RPC_CONCURRENCY, getNftSVG)` 批量拉取，逻辑不变。
- `getCardOverviewBatch` 保留在 `ScratchCard.js`（`manage-cards` 仍用），本 change 不删。

## D3 — 保持全局排序语义

explore 现有排序（newest / price / top-prize / win-rate）是**全集排序**。分页拉取必须**翻完所有 Active 页**再排序，不能边翻边排/边展示（否则排序只覆盖首页）。故 `refresh()` 先 `await listCardOverviewsByStatus(Active)` 拿全集，再走原 `enriched → sorted` 客户端管线。UX 不变。

## D4 — 去掉冗余客户端 active 过滤

服务端已只返 Active，`filtered = enriched.filter(status==='active')` 变冗余。可移除该 filter（`sorted` 直接吃 `enriched`），或保留作纵深防御。**决定：移除**，避免「服务端语义 + 客户端再筛」两处口径漂移；`getCardStatus`/`CardStatusBadge` 仍保留（详情/徽章用）。`subtitleCount` 的 `total` 改用 overviews 全量长度即可。

## D5 — 语义修正是净收益，无需回退开关

旧 mint-time 枚举漏掉「未售出新卡」、丢弃「售罄仍 active 卡」；create-time 枚举 + `Active` 过滤后两者都正确进入 explore。这是 explore 目录一直想要的行为（最该被发现的新卡此前查不到），直接吸收，无兼容顾虑（仅本地部署、主网暂缓）。

## D6 — management scratchcardAdmin 改全局按状态（Paused + Stopped 两趟）

管理面板的诉求是「运营看全平台需关注的下架/停售卡」，by-creator 枚举天然做不到全局（要遍历所有 creator）。改为**全局按状态两趟分页**：

```js
const [paused, stopped] = await Promise.all([
    listCardOverviewsByStatus(CardStatusFilter.Paused),   // paused && !stopped
    listCardOverviewsByStatus(CardStatusFilter.Stopped),  // stopped（链上 stopped ⇒ paused 恒真）
])
const rows = [...paused, ...stopped]   // 两档互斥（_statusMatches 口径），无重复
```

- **为何两趟而非 `All` 客户端筛**：`All` 会把占多数的 active 卡也拉回再丢，浪费往返；`Paused`/`Stopped` 两档合起来正好是「非 active 全集」且互斥（`Paused=paused&&!stopped`、`Stopped=stopped`，不重叠），精准且省。
- **去 creator 必填输入**：面板从「输地址 → 加载」改为进页/点按钮直接全局加载。原 `balanceOfCardsByCreator` + `tokenOfCreatorByIndex` + `getCardOverviewBatch` 三段 by-creator 管线整体移除（`getCardOverviewBatch` 本体保留给 `manage-cards`）。
- **排序**：默认按 `createdAt` 或状态分组呈现即可（沿用现有列不变：Card / Name / Status / Remaining / Supply / Price）。两趟已是全集，客户端排序覆盖全量。
- **i18n**：`Management.scratchcardAdmin` 的 `creatorPlaceholder` / `loadCreator` / `empty` 文案随「去 creator 输入」调整（改为全局加载语义），7 语言同步。

## 非目标

- 不引入无限滚动 / 服务端游标 UI：explore / 管理面板仍一次性翻完全集 + 客户端排序（发行量级小，够用；量级增长后的事件索引优化仍是未来项，与合约方案 §6 一致）。
- 不消费 `All` 档、不在 explore 加状态筛选下拉：explore 只接 `Active`；管理面板接 `Paused` + `Stopped`。
- 不动 `manage-cards`（by-creator / by-ids 路径不受改名影响，`getCardOverviewBatch` 保留）。
