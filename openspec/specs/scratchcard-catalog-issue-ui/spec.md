# scratchcard-catalog-issue-ui Specification

## Purpose
规范刮刮卡浏览（Buy Card）与发行（Mint Card）前端：目录展示与筛选口径，以及发行人多步发行流程的步骤划分、paytoken 选择与表单样式。
## Requirements
### Requirement: Explore 仅展示 Active 卡

`/launch/scratchcard/buy-card` SHALL 通过合约只读 `ScratchCard.getCardOverviewsByStatus(Active, cursor, limit)`（`limit ≤ 20 = MAX_OVERVIEW_BATCH`）服务端按状态分页拉取目录，翻页累计至耗尽后再做客户端全局排序；SHALL 仅列出 status == active 的卡，SHALL NOT 提供状态筛选（active/paused/stopped/all）与币种筛选下拉。暂停/停止卡改由管理界面 `/launch/management/scratchcard` 查看。排序与网格/列表视图切换保留。

覆盖面 SHALL 含**所有已 create 的 Active 卡**（含未售出新卡与售罄仍 active 卡），SHALL NOT 依赖旧的「`totalSupplyOfCards` + `tokenByIndexOfCards` 全量拉取 + 客户端 filter active」路径（该路径漏未售出、丢售罄卡）。

翻页终止 SHALL 仅依据 `nextCursor`（续传至 `nextCursor >= totalCards()` 视为耗尽），SHALL NOT 用「本页返回条数 < limit（含 0 条）」判断结束——命中稀疏时空页不代表遍历结束。

#### Scenario: Explore 只见 Active
- **WHEN** 用户打开刮刮卡 Explore
- **THEN** 只显示 active 卡，无状态/币种筛选控件

#### Scenario: 未售出新卡可被发现
- **WHEN** 发行人刚 create 一张尚未被购买的 active 卡
- **THEN** 该卡出现在 Explore 列表（服务端 `getCardOverviewsByStatus(Active,…)` 覆盖所有已 create 卡，不再依赖首次购买 mint 才入列）

#### Scenario: 稀疏命中翻页不提前收尾
- **WHEN** 某页返回条数 < limit（或 0 条）但 `nextCursor < totalCards()`
- **THEN** 前端据 `nextCursor` 继续翻下一页，直到 `nextCursor >= totalCards()` 才停止，不漏查后段卡

#### Scenario: 翻完全集后再全局排序
- **WHEN** 用户选择排序（newest / price / top-prize / win-rate）
- **THEN** 排序作用于翻完所有 Active 页的全集（非单页局部），UX 与原全量拉取一致

### Requirement: Issue 四步流程

刮刮卡发行 `/launch/scratchcard/mint-card` SHALL 为 4 步：(1) 基本信息（名称/单价/数量/描述/配色，不含 paytoken）、(2) 奖档、(3) 概率与利润预览、(4) 确认与发行（含 paytoken 选择）。SHALL NOT 含独立的「卡面设计」步骤（原 Step 4 Card Design 删除）。

#### Scenario: 四步发行
- **WHEN** 发行人走发行流程
- **THEN** 依次见基本信息 / 奖档 / 概率预览 / 确认（4 步），无卡面设计步

### Requirement: paytoken 在确认步且支持 GLC

paytoken 选择 SHALL 位于确认步（第 4 步），币种列表参考彩票口径（`Object.keys(CoinList)`，含 GLC + USDC），SHALL NOT 仅限稳定币白名单（`ScratchCardPayCoins`）。

#### Scenario: 确认步选 paytoken
- **WHEN** 发行人到达确认步
- **THEN** 可选 paytoken（含 GLC），选定后方可提交发行

### Requirement: 发行表单输入背景统一

刮刮卡发行表单的输入框/下拉背景 SHALL 与彩票表单一致（`bg-bg-overlay` 不透明），SHALL NOT 使用半透明 `bg-bg-overlay/50`。

#### Scenario: 输入背景一致
- **WHEN** 发行人查看发行表单输入控件
- **THEN** 背景为不透明 `bg-bg-overlay`，与彩票输入风格一致

