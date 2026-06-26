## ADDED Requirements

### Requirement: 我的渠道（注册 / 改名 / 自提收益）

前端 SHALL 提供「我的渠道」（PC only）：`getChannelByAddr(me)` 判定是否已注册；已注册展示 id/name + 待提 `pendingOf(id)` + 累计 `accruedOf`/`withdrawnOf`，并提供 `withdraw()` 自提（待提为 0 时禁用）与 `changeChannelName` 改名；未注册提供 `registerChannel`。

#### Scenario: 渠道方自提收益
- **WHEN** 已注册渠道方在我的渠道点击「提取」且 `pendingOf(id)` > 0
- **THEN** 前端调 `withdraw()`，全额提到调用方自己，成功后刷新待提为 0

#### Scenario: 未注册则可注册
- **WHEN** `getChannelByAddr(me)` 返回 id == 0
- **THEN** 显示注册表单，提交调 `registerChannel(name, deadline)`

### Requirement: 渠道分页列表 + 全局口径

前端 SHALL 用 `getChannelCount` + `getChannelsPaged(startId, count)`（count ≤ 20）分页遍历渠道列表，去除任何启用/禁用 UI。SHALL 展示全局口径 `totalAccrued` / `totalWithdrawn` 及派生「全局待提 = totalAccrued − totalWithdrawn」。

#### Scenario: 分页浏览渠道
- **WHEN** 用户翻页
- **THEN** 前端按 `getChannelsPaged(startId, 20)` 拉取该页 ChannelInfo（id/chn/name），展示并支持上一页/下一页

#### Scenario: 全局口径展示
- **WHEN** 渠道列表加载
- **THEN** 展示 `totalAccrued`、`totalWithdrawn` 与全局待提

## REMOVED Requirements

### Requirement: 渠道启用/禁用 UI
**Reason**: 合约删除 `disableChannel`/`enableChannel` 与 `status` 字段；渠道分润改为记账 + 自提。
**Migration**: 删除 hooks 的 `disableChannel`/`enableChannel`/`statusEl` 与 status 解构；`getChannelByAddr`/`getChannelById` 改为 2 返回值（去 status）。
