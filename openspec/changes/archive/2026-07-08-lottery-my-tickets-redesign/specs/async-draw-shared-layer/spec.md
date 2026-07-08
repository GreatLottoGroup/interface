## MODIFIED Requirements

### Requirement: 开奖状态徽章组件

通用层 SHALL 提供 `DrawStateBadge` 组件，渲染 `pending` / `drawing` / `requested` / `recoverable` / `drawn` / `unknown` 各态的视觉徽章。组件 SHALL 接受可选的 `labels` 映射用于本地化标签；未传 `labels` 时 MUST 回退到内置 `DEFAULT_LABELS`（含新增的 `pending`/`drawing` 默认标签），以保证既有消费端（如 scratchcard `DrawProgress`）与既有单测在不传 `labels` 时行为不变。

#### Scenario: 渲染对应状态
- **WHEN** 以某一状态值渲染 `DrawStateBadge`
- **THEN** 显示与该状态对应的标签/样式 chip

#### Scenario: 未传 labels 回退默认（向后兼容）
- **WHEN** 消费端不传 `labels`（如 `DrawProgress`）以 `requested`/`recoverable`/`drawn` 渲染
- **THEN** 使用内置 `DEFAULT_LABELS`，视觉与文案与本 change 前一致

#### Scenario: 传 labels 本地化
- **WHEN** 消费端传入本地化 `labels`（如彩票 my-tickets 传 `statusPending`/`statusDrawing`/`statusDrawn`）
- **THEN** 徽章按传入标签渲染
