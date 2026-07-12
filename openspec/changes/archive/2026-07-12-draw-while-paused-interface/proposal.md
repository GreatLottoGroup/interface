## Why

前端 `WaitingCardCard` 当前对 paused / stopped 两种状态都禁用「开奖」入口，忠实镜像了合约旧行为（`burnCardForDraw` 对 paused 也 revert）。上游合约 change `draw-while-paused-contract` 放开了暂停期开奖（暂停只停售、不停已持卡人开奖），前端须同步放开——否则暂停卡的持卡人仍被前端拦住、无法开奖。

## What Changes

- `WaitingCardCard` 开奖入口的禁用条件从 `status !== 'active'`（paused || stopped）收窄为**仅 `status === 'stopped'`**。paused 卡的「开奖」入口 SHALL 可点。
- 理由提示只在 stopped 显示（「已停售」）；删除 paused 的「已暂停 — 不能开奖」提示。`CardStatusBadge`（含 PAUSED 徽章）保留作纯信息展示。
- 购买页（`scratchcard/card/page.js`）对暂停卡「禁买 / 禁 buyAndDraw」**不变**（合约 `_buy` 仍挡暂停）。
- 无 ABI 变更、无 hook 签名变更（上游仅删内部 revert 守卫）。

## Capabilities

### New Capabilities
<!-- 无新增 capability -->

### Modified Capabilities
- `scratchcard-draw-recovery`: 「开奖入口状态门禁」需求修订——WaitingCardCard 仅在 `stopped` 时禁用开奖入口；paused 卡入口可用（对齐上游合约放行）。

## Impact

- 前端：[src/app/launch/scratchcard/my-cards/components/WaitingCardCard.jsx](../../../src/app/launch/scratchcard/my-cards/components/WaitingCardCard.jsx)（禁用条件 + 提示）。
- 测试：[WaitingCardCard.test.jsx](../../../src/app/launch/scratchcard/my-cards/components/__tests__/WaitingCardCard.test.jsx) 的 paused 用例改为「入口 enabled、无 can't-draw 提示」。
- i18n：`messages/*.json` 的 `ScratchCard.mine.pausedCantDraw` 键不再被引用（先保留、后续清理）。
- 依赖上游：合约 change `draw-while-paused-contract` 必须先合并/部署（本地/测试网重部署），否则前端放行后 draw 交易仍会 revert。跨仓协调 `.claude-workspace/coordination/2026Q3-draw-while-paused.md`。
- 关联（非本 change spec）：issue #2「开奖区块下拉 → 弹窗 modal」为纯 UX 直改，随本 change 实现阶段一并落地，不进 spec。
