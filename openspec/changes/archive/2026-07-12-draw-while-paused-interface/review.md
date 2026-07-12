status: approved
date: 2026-07-12

# 方案 Review：draw-while-paused-interface

独立 reviewer 按 6 维审查。change 目标：把 `WaitingCardCard` 开奖入口禁用条件从 `status!=='active'`（paused||stopped）收窄为仅 `stopped`，对齐上游合约 `draw-while-paused-contract`（`burnCardForDraw` 已放行 `isPaused`）。

## D1 Scope 单一 — PASS

spec/tasks 只做「前端放开 paused 开奖禁用」一件事：delta 仅改单一需求「开奖入口状态门禁」，tasks 全部围绕 `WaitingCardCard` + 其单测 + 联调，无越界。issue #2（开奖区块下拉→弹窗）被三处一致地排除在 spec 外（proposal L26 / design L17 / 协调文档 L17），且 tasks.md 未列任何 issue #2 任务——spec 与 tasks 都保持纯粹。
注（非阻断）：issue #2 声明「随实现阶段一并落地」，实现时应单独 commit / 清晰分隔，避免与本 change 的逻辑改动混在同一 diff 拖累代码 review。

## D2 Breaking 标注 — PASS

delta MODIFIED 忠实：需求头 `### Requirement: 开奖入口状态门禁` 与基线 (line 140) 逐字一致；基线保留元素（`getCardStatus(ov.card)` 门禁、`CardStatusBadge` 渲染、避免必然 revert 的立意）全部保留并正确反转（paused 不再 revert）。基线唯一场景「非 active 卡禁开奖」的 paused 前提已因行为变更而失效，delta 将其正确拆为 3 个场景（stopped 禁 / paused 可 / active 可）取代——无遗漏应保留的场景。无 ABI / hook 变更声明与协调文档一致（proposal L10、design L16、协调文档 L26/L32 均确认上游仅删内部 revert 守卫、签名不变）。

## D3 决策覆盖 tasks — PASS

design 三项决议均有 task 对应：门禁 `!active`→`stopped`（task 1.1）、理由提示仅 stopped（task 1.2）、注释更新（task 1.3）。测试覆盖完整：paused 入口 enabled 且无提示（task 2.1）、stopped 仍 disabled + 提示、active 不变（task 2.2）、e2e 复核旧「paused 不能开奖」断言（task 3.3）。design 关于代码事实的描述（`active` 仅用于门禁、`getCardStatus` stopped 优先）与真实代码一致（`WaitingCardCard.jsx` L42/81/88、`CardStatusBadge.jsx` L8-13）。

## D4 跨仓一致性 — PASS

协调文档两仓 change 齐备（ScratchCard `draw-while-paused-contract` 为行为契约源 + interface `draw-while-paused-interface`）；依赖顺序明确「合约先合并/重部署 → 前端后行」（协调文档 L19-26/L34-36）。「前端先于合约放行 → draw 交易 revert」风险被三处点出（proposal L25、design L28 Risks、tasks 3.1）。协调文档「跨仓一致性 review」清单已列语义两端一致 / 依赖无环 / 无 ABI breaking / 购买路径仍挡暂停。

## D5 不可逆 / 资金风险 — N/A（无风险）

纯前端禁用条件收窄，无链上不可逆动作、无资金路径改动；回滚仅需还原 `active` 门禁（design L36）。唯一「引导用户发出必然 revert 交易」的隐患已由依赖顺序（合约先部署）消解，且本地联调用 `deploy-local-and-sync` 重部署（design L28）。购买页对暂停卡禁买不变（合约 `_buy` 仍挡），未新增任何会 revert 的用户入口。

## D6 替代方案 — PASS

design L24 记录被否决方案：「保留 paused 禁用但改文案为『暂停中仍可开奖』」——理由充分（与实际可开奖行为矛盾、误导用户）。i18n 死键处理也记录了取舍（先留 7 语言键、归档时清理，避免放大 diff，design L29 / proposal L24）。

## 整体结论

**approved。** 6 维无 FAIL：D2（MODIFIED 忠实 + 无 ABI 变更）与 D5（无不可逆/资金风险）均通过，跨仓依赖顺序清晰、风险点已点出。方案单一、决策全覆盖 tasks、替代方案已记录。可进入实现阶段。

唯一非阻断建议：实现 issue #2（下拉→弹窗 UX 直改）时与本 change 的门禁逻辑改动分开 commit，保持代码 review 清爽。
