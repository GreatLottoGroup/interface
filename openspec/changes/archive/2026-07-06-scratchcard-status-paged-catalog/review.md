# 方案 Review — scratchcard-status-paged-catalog

status: approved
review-date: 2026-07-06
reviewer: 独立方案 reviewer（阶段③ 后硬门，未参与本 change 撰写）
verdict-basis: 初审 needs-revision（D2 spec-hygiene：改名 MODIFIED requirement 未配 REMOVED）→ 已修复（REMOVED+ADDED 拆分）→ D2 通过。correctness / 资金 / 跨仓一致性初审即全过。

Revision 2026-07-06: D2 resolved via REMOVED+ADDED split — 旧 `管理暂停/停止卡视图（按 creator）` 移入 `## REMOVED Requirements`（含 Reason + Migration），新 `管理暂停/停止卡视图（全局按状态）` 移入 `## ADDED Requirements`（2 scenarios 保留）；`管理员面板按合约分组`（header 不变、仅 body 改）留在 MODIFIED，正确；tasks §8.3 已补归档孤儿检查。`--strict` 通过。所有维度 PASS，转 approved。

---

## D1 — Scope 单一 · PASS

本 change 只做一件事：把 interface 迁到合约 change `card-status-paged-query` 新增/改名的 selector 上。四条代码改动（`ScratchCard.js` 加两个 read helper、`ScratchCardNFT.js` 两个改名、`buy-card` explore 数据源重写、`scratchcardAdmin` 全局按状态重写）都是「消费 by-status 查询」这一单元的不同消费点，不是散摊。

scratchcardAdmin 的 by-creator→global 重写**不是 scope-creep**：合约把全局枚举语义从「有购买余量的卡」改为「所有已 create 卡」并新增 `getCardOverviewsByStatus`，管理面板「看全平台下架/停售卡」的诉求原本 by-creator 枚举做不到（design D6 + coordination doc :18 均记为本环预留）。它与 explore 共享同一个新 hook `listCardOverviewsByStatus`，属同一「接入 by-status」单元。证据：`proposal.md:16`、`design.md:62-77`、coordination doc :18。

## D2 — Breaking 标注 · FAIL（低危，可快修）

改名 selector 破坏面标注**诚实且完整**：`totalSupplyOfCards→totalCards`、`tokenByIndexOfCards→cardByIndex` 三个消费点全部被 tasks 覆盖，我用 grep 独立核实 interface src（排除 abi json）恰好命中这三处、无遗漏：
- `hooks/contracts/ScratchCardNFT.js:92/94/183/184`（wrap + export）→ tasks §3.1-3.3
- `scratchcard/buy-card/page.js:37/54/65/93` + :28 注释（唯一业务消费方）→ tasks §4.1/4.4
- `hooks/contracts/__tests__/ScratchCardNFT.test.jsx:43-44`（断言）→ tasks §6.1

ABI 已同步核实通过：`ScratchCard.json` 含 `getCardOverviewsByStatus` + `CardStatusFilter`；`ScratchCardNFT.json` 含 `totalCards`/`cardByIndex`/`cardStatusByIndex`，旧名 `totalSupplyOfCards`/`tokenByIndexOfCards` 在两个 json 里均为 0 命中（已去）。

**FAIL 点（spec delta 完整性，非代码破坏面）**：admin-console-ui 的 spec delta 把既有 requirement header
`### Requirement: 管理暂停/停止卡视图（按 creator）`（baseline spec :48）
改写为
`### Requirement: 管理暂停/停止卡视图（全局按状态）`（delta :29），
且只放在 `## MODIFIED Requirements` 下、**没有配套 `## REMOVED Requirements` 删除旧 header**。OpenSpec 的 MODIFIED 按 requirement **header 文本**匹配 baseline；改了 header 等于「MODIFY 一个不存在的 requirement」。`openspec validate --strict` 我实测**通过**（结构校验不 cross-check baseline header），但 `openspec archive`（"update main specs"，tasks §8.3 会跑）应用 delta 时，很可能把旧 `（按 creator）` requirement 遗留在 baseline，新增一条 `（全局按状态）`，产生孤儿/重复。

同理 `管理员面板按合约分组` requirement 的 `scratchcard` 子项从 baseline 的「按 creator 查询」(:15) 改为「全局按状态查询」(delta :12)——这一条 header 未变、body 改，是 MODIFIED 的正确用法，无问题。

catalog-issue-ui 的 `Explore 仅展示 Active 卡` header 与 baseline 逐字一致（body 改），正确。

修法见文末 fix-list #1。

## D3 — 决策覆盖 tasks · PASS

design D1-D6 与 tasks 双向可追溯：
- D1（终止只看 `nextCursor`）→ tasks §2.2 + spec scenario「稀疏命中翻页不提前收尾」
- D2（explore 删旧 by-index 管线）→ tasks §4.1
- D3（翻完全集再排序）→ tasks §4.5
- D4（删冗余客户端 active filter + `subtitleCount.total` 改全量长度）→ tasks §4.3
- D5（语义修正净收益，无回退开关）→ 无独立 task，属「不做兼容层」的负向决策，由 §4.1 数据源切换天然吸收，合理
- D6（scratchcardAdmin 全局两趟）→ tasks §5.1-5.5

反向：每条 task 都能溯回 design 或 proposal（i18n §5.4 溯 design D6 末段、单测 §6 溯 proposal「单测」段）。无越界 task、无孤儿决策。

## D4 — 跨仓一致性 · PASS

依赖顺序成立且已就绪：coordination doc :34-42 明确「合约先行→interface」，合约 change `card-status-paged-query` tasks §1-5/§7.1-7.4 全 `[x]`（实现+forge 全绿 183/184 tests + 代码 review + `/security-review` pass），ABI 已同步、chain-31337 已部署（本 change tasks §1 全 `[x]`）。coordination doc :18 已登记本 interface change-id `scratchcard-status-paged-catalog`。

消费方无「合约不提供的行为」：我逐行核对合约 `getCardOverviewsByStatus`（ScratchCard.sol:363-395）与 design 消费假设——`(CardOverview[] result, uint256 nextCursor)` 返回、`CardOverview` 字段（`card`/`prizePool`/`remainingCards`/`pendingCount`/`awardRemaining`，与 explore 现读的 `ov.card`/`ov.remainingCards`/`ov.prizePool` 同形）、`limit 1..20` 约束、`CardStatusFilter{All=0,Active=1,Paused=2,Stopped=3}` 枚举值——全部与 design.md:9-15 一致。合约 `_statusMatches`（:398-403）的 Paused=`p&&!s`、Stopped=`s` 互斥口径与 design D6「两趟互斥无重复」claim 一致。

## D5 — 不可逆 / 资金风险 · PASS

纯只读前端 change：全部改动只调 view 函数（`getCardOverviewsByStatus`/`totalCards`/`cardByIndex`/`cardStatusByIndex`/`getCardOverviewBatch`/`getNftSVG`），不碰 write/fee/burn/mint/approve/permit 任何资金或不可逆路径。

唯一 correctness 风险 = 分页终止契约，已独立核验**正确**：
- 合约保证 `cursor >= total` → 返回 `(new CardOverview[](0), total)`（ScratchCard.sol:371-373）。
- 循环体 `while (i < total && ...)` 每轮 `++i`（:385），故 `cursor < total` 时 `nextCursor = i > cursor`；耗尽时 `nextCursor == total <= cursor`。
- design D1 的 `listCardOverviewsByStatus` 用 `if (nextCursor <= cursor) break`（design.md:31）与上式精确吻合：`cursor < total` 永远推进不 break，`cursor >= total` 立即 break。`total==0` 首轮 `0 >= 0` → `([],0)`，`0<=0` break 返回 `[]`（design.md:38 已列此 edge）。
- **关键：终止绝不看 `result.length < limit`**——合约 `MAX_STATUS_SCAN_WINDOW=256` 会在命中稀疏时返回不足 limit（含 0 条）并推进 cursor（ScratchCard.sol:360-361 NatSpec 明写），design D1 与 spec scenario「稀疏命中翻页不提前收尾」均正确规定只看 `nextCursor`。若误用 `length<limit` 收尾会静默漏查后段卡——本 change 明确避开，spec 三处（proposal :14/:26、spec delta :9/:19-21、design D1）反复钉死。

## D6 — 替代方案 · PASS

design 记录了被拒方案 + 理由：
- D4：客户端 active filter「移除 vs 保留作纵深防御」，决定移除，理由「避免服务端语义+客户端再筛两处口径漂移」（design.md:54-56）。
- D6：admin 用 `All` 档客户端筛 vs `Paused`+`Stopped` 两趟——拒 `All`，理由「`All` 把占多数的 active 卡也拉回再丢、浪费往返；两档合起来正好非-active 全集且互斥」（design.md:74）。
- 「非目标」段（:79-83）明列不做无限滚动/服务端游标 UI、不消费 `All`、不动 manage-cards，与合约方案 §6 未来项对齐。
- 上游合约 design 亦存档了方案 A（另加 `_allIssuedCards`）vs B（挪 create 登记）的取舍（card-status-query-design.md:41-60），本 change 作为下游正确继承 B。

---

## Fix-list（needs-revision）

1. **[spec delta — admin-console-ui]** 修复 renamed MODIFIED requirement 的归档隐患。当前 delta 把 `管理暂停/停止卡视图（按 creator）` 改名为 `管理暂停/停止卡视图（全局按状态）` 放在 `## MODIFIED Requirements` 下，但 OpenSpec 按 header 文本匹配 baseline，改名等于 modify 一个不存在的 requirement，`openspec archive` 更新 main specs 时会遗留旧 `（按 creator）` requirement 成孤儿。二选一：
   - (a) 在 delta 增加 `## REMOVED Requirements` 段删除 `### Requirement: 管理暂停/停止卡视图（按 creator）`，并把新内容作为 `## ADDED Requirements` 的 `### Requirement: 管理暂停/停止卡视图（全局按状态）`；或
   - (b) 保持 header 文本稳定（如统一用不含口径后缀的 `### Requirement: 管理暂停/停止卡视图`），仅在 MODIFIED body 内改「按 creator→全局按状态」，避免 header 漂移。
   推荐 (b)（最小改动、header 稳定利于后续 diff）。改完重跑 `openspec validate --strict` 并在归档前实测 `openspec archive --yes`（或 dry 检查）确认 baseline 只剩一条该 requirement。

2. **[tasks — §8.3 / 归档流程]** 归档前显式核对：应用 delta 后 baseline `admin-console-ui/spec.md` 中「管理暂停/停止卡视图」相关 requirement 仅存一条（新口径），无 `（按 creator）` 残留。可作为 §8.1 validate 之外的一条 archive-前检查项补入 tasks。

（以上两项修完即可转 approved；correctness/资金/跨仓维度无需改动。）
