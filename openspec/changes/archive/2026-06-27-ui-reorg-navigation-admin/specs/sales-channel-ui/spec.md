## MODIFIED Requirements

### Requirement: 渠道分页列表 + 全局口径

公开渠道页 `/launch/channel` SHALL 仅保留「我的渠道」（注册/改名/自提收益），SHALL NOT 展示全渠道分页列表，SHALL NOT 展示 Total Withdrawn / Global Pending 全局指标。全渠道列表 + 每渠道分润/提取明细 + 全局口径 SHALL 迁至管理界面 `/launch/management/channel`（owner-only，见 admin-console-ui）。原公开 `channelList.js` 组件 SHALL 删除。

#### Scenario: 公开渠道页只显示我的渠道
- **WHEN** 用户打开 `/launch/channel`
- **THEN** 只展示「我的渠道」，无全渠道列表、无 Total Withdrawn / Global Pending

#### Scenario: 全渠道列表在管理界面
- **WHEN** owner 打开 `/launch/management/channel`
- **THEN** 展示全渠道分页列表 + 全局口径 + 每渠道明细
