## 1. 前端改动

- [x] 1.1 [WaitingCardCard.jsx](../../../src/app/launch/scratchcard/my-cards/components/WaitingCardCard.jsx)：开奖入口禁用条件从 `!active`（paused||stopped）改为仅 `status === 'stopped'`（`drawDisabled = status === 'stopped'`，`WriteBtn disabled={drawDisabled}`）
- [x] 1.2 理由提示仅在 `drawDisabled` 时渲染 `stoppedCantDraw`；删除 paused 分支的 `pausedCantDraw` 展示
- [x] 1.3 更新组件顶部注释「only active cards can be drawn」为「仅 stopped 禁用；paused 可开奖」

## 2. 前端测试（vitest）

- [x] 2.1 [WaitingCardCard.test.jsx](../../../src/app/launch/scratchcard/my-cards/components/__tests__/WaitingCardCard.test.jsx)：`paused` 用例改为断言开奖入口 **enabled** 且无 can't-draw 提示
- [x] 2.2 保留 `stopped` 用例（disabled + 「已停售」提示）；`active` 用例不变；新增 gateOpen→modal dialog 断言
- [x] 2.3 `pnpm test:run` 相关用例全绿（Modal 4 + WaitingCardCard 6 + my-cards 全绿，27 tests）

## 3. 验证 / 联调

- [ ] 3.1 依赖：上游合约 `draw-while-paused-contract` 已本地/测试网重部署（否则 draw 会 revert）— 待部署阶段
- [ ] 3.2 `pnpm dev` 手测：暂停自己持有的卡 → Waiting 页「开奖」可点、完成一次 draw；购买页对暂停卡仍禁买 — 待联调
- [x] 3.3 复核 e2e：`13-scratch-lifecycle.spec.js` 只断言「购买页 buy&draw 暂停禁用」（仍正确，合约 `_buy` 仍挡），无「持有卡暂停不能开奖」断言 → 无需改

## 4. Review / 跨仓

- [x] 4.1 `/flow-review-spec draw-while-paused-interface` 方案 review → approved（6/6 PASS，见 review.md）
- [x] 4.2 代码 review → LGTM，5 minor：已处理 4（Modal `closable` 门控 mid-submit / gate 改 fail-closed / `onCloseGate` memoize / 补 Modal 测试）；余 1 = `pausedCantDraw` 死键留归档清理
- [x] 4.3 更新协调文档 `.claude-workspace/coordination/2026Q3-draw-while-paused.md` 状态 + 勾选跨仓一致性 review
