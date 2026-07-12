## MODIFIED Requirements

### Requirement: 开奖入口状态门禁

WaitingCardCard SHALL 依 `getCardStatus(ov.card)` 门禁开奖入口：**仅** `status === 'stopped'` 时 MUST 禁用「开奖」入口并给出理由（「已停售」）；`paused` 卡的「开奖」入口 MUST 保持可用（暂停只停售、不影响已持卡人开奖，对齐上游合约 `burnCardForDraw` 仅对 `isStopped` revert）。任意状态下 SHALL 渲染 `CardStatusBadge`（含 PAUSED 徽章作信息展示）。

购买页对暂停卡的「禁买 / 禁 buyAndDraw」不受本需求影响（合约 `_buy` 仍对 `isPaused` revert）。

#### Scenario: stopped 卡禁开奖

- **WHEN** 持有卡处于 stopped
- **THEN** 开奖入口 disabled 并显示「已停售」理由，用户无法进入刮开手势

#### Scenario: paused 卡可开奖

- **WHEN** 持有卡处于 paused（未 stopped）
- **THEN** 「开奖」入口 enabled、不显示 can't-draw 理由，用户可进入 DrawGate 刮开手势
- **AND** 仍渲染 PAUSED 状态徽章

#### Scenario: active 卡可开奖

- **WHEN** 持有卡处于 active
- **THEN** 「开奖」入口 enabled、不显示 can't-draw 理由
