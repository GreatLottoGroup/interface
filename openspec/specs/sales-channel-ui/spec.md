# sales-channel-ui Specification

## Purpose
TBD - created by archiving change frontend-contract-sync-2026q2. Update Purpose after archive.
## Requirements
### Requirement: 我的渠道（注册 / 改名 / 自提收益）

前端 SHALL 提供「我的渠道」（PC only）：`getChannelByAddr(me)` 判定是否已注册；已注册展示 id/name + 待提 `pendingOf(id)` + 累计 `accruedOf`/`withdrawnOf`，并提供 `withdraw()` 自提（待提为 0 时禁用）与 `changeChannelName` 改名；未注册提供 `registerChannel`。

#### Scenario: 渠道方自提收益
- **WHEN** 已注册渠道方在我的渠道点击「提取」且 `pendingOf(id)` > 0
- **THEN** 前端调 `withdraw()`，全额提到调用方自己，成功后刷新待提为 0

#### Scenario: 未注册则可注册
- **WHEN** `getChannelByAddr(me)` 返回 id == 0
- **THEN** 显示注册表单，提交调 `registerChannel(name, deadline)`

### Requirement: 渠道分页列表 + 全局口径

公开渠道页 `/launch/channel` SHALL 仅保留「我的渠道」（注册/改名/自提收益），SHALL NOT 展示全渠道分页列表，SHALL NOT 展示 Total Withdrawn / Global Pending 全局指标。全渠道列表 + 每渠道分润/提取明细 + 全局口径 SHALL 迁至管理界面 `/launch/management/channel`（owner-only，见 admin-console-ui）。原公开 `channelList.js` 组件 SHALL 删除。

#### Scenario: 公开渠道页只显示我的渠道
- **WHEN** 用户打开 `/launch/channel`
- **THEN** 只展示「我的渠道」，无全渠道列表、无 Total Withdrawn / Global Pending

#### Scenario: 全渠道列表在管理界面
- **WHEN** owner 打开 `/launch/management/channel`
- **THEN** 展示全渠道分页列表 + 全局口径 + 每渠道明细

