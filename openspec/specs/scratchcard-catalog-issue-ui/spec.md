# scratchcard-catalog-issue-ui Specification

## Purpose
规范刮刮卡浏览（Buy Card）与发行（Mint Card）前端：目录展示与筛选口径，以及发行人多步发行流程的步骤划分、paytoken 选择与表单样式。

## Requirements
### Requirement: Explore 仅展示 Active 卡

`/launch/scratchcard/buy-card` SHALL 仅列出 status == active 的卡，SHALL NOT 提供状态筛选（active/paused/stopped/all）与币种筛选下拉。暂停/停止卡改由管理界面 `/launch/management/scratchcard` 查看。排序与网格/列表视图切换保留。

#### Scenario: Explore 只见 Active
- **WHEN** 用户打开刮刮卡 Explore
- **THEN** 只显示 active 卡，无状态/币种筛选控件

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
