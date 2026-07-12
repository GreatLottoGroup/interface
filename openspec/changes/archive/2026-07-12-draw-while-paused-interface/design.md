## Context

`WaitingCardCard`（我的刮刮卡 › Waiting）用 `const active = status === 'active'` 门禁开奖入口，`!active` 时禁用按钮并显示 `pausedCantDraw` / `stoppedCantDraw`。这是对合约旧行为（`burnCardForDraw` 对 paused 也 revert）的忠实镜像。上游 change `draw-while-paused-contract` 已放行暂停期开奖，前端须收窄禁用条件为 stopped-only，否则暂停卡持卡人被前端错误拦截。

`getCardStatus`（`CardStatusBadge`）口径：stopped 优先于 paused（`isStopped → 'stopped'`，否则 `isPaused → 'paused'`，否则 `'active'`）。

## Goals / Non-Goals

**Goals:**
- WaitingCardCard 仅在 `stopped` 时禁用开奖入口；paused / active 均可开奖。
- 提示语只在 stopped 显示；paused 不再显示「不能开奖」。
- 状态徽章保留（PAUSED 仍可见，纯信息）。

**Non-Goals:**
- 不改购买页对暂停卡的禁买逻辑（合约侧仍挡）。
- 不改 hooks / ABI（上游仅删内部守卫）。
- issue #2（开奖区块下拉 → 弹窗 modal）为纯 UX 直改，**不在本 change spec / tasks 内**，随实现阶段一并落地。

## Decisions

**决策：门禁条件 `!active` → `status === 'stopped'`。**
- 实现：`WaitingCardCard` 内把 `const active = status === 'active'` 用作禁用判据处，改为 `const drawDisabled = status === 'stopped'`；`WriteBtn disabled={drawDisabled}`；理由仅在 `drawDisabled` 时渲染 `stoppedCantDraw`。
- 理由：与上游合约「仅 isStopped 挡 draw」精确对齐；paused 只是「停售」信息态。
- 备选：保留 paused 禁用但改文案为「暂停中仍可开奖」——否决，与实际可开奖行为矛盾、误导。

## Risks / Trade-offs

- [前端先于合约放行 → draw 交易 revert] → 协调文档锁定依赖顺序：合约先合并/重部署，前端后行。本地联调用 `deploy-local-and-sync` 重部署。
- [pausedCantDraw i18n 键成死键] → 先保留 7 语言键、归档时清理，避免本 change 触碰 7 份翻译文件放大 diff。

## Migration Plan

1. 上游合约 `draw-while-paused-contract` 合并 + 本地/测试网重部署。
2. 改 `WaitingCardCard` + 更新 `WaitingCardCard.test.jsx`。
3. `pnpm test:run` 全绿；`pnpm dev` 手测暂停卡可开奖。
- 回滚：还原 `active` 门禁即可。

## Open Questions

- 无。
