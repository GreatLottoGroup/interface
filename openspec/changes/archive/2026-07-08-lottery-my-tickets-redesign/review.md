# 方案 Review — lottery-my-tickets-redesign

status: approved
date: 2026-07-08 (re-reviewed after author fixes)
reviewer: independent spec-review gate (fresh eyes; not the author)
verdict-driver: prior D2 FAIL resolved by author revision → overall approved
history: 2026-07-08 initial verdict needs-revision (D2 FAIL); 2026-07-08 re-review → approved

## Summary

The design is technically sound, the double-draw premise is real and correctly diagnosed, and the change is genuinely frontend-only (no contract/ABI/cross-repo). All six dimensions now pass. The prior **D2 (breaking annotation)** failure — the `/launch/lottery/my-tickets` page already governed by `lottery-instant-draw-ui`, and the shared `DrawStateBadge` (governed by `async-draw-shared-layer`) being modified while the proposal declared "Modified Capabilities: none / consumed as-is" — has been fixed correctly. See "Re-review resolution" below.

## Dimension verdicts (post-fix)

| Dim | Verdict | Evidence |
|-----|---------|----------|
| D1 Scope single | PASS | One page redesign (`lottery/my-tickets`). NFT grid, 3-state status, winnings/debt, action area, filter tabs, auto-refresh, and the two shared additions (`NftSvgImage`, `DrawStateBadge` extension) are all in service of that single page. The embedded double-draw correctness fix is intrinsic to the status-display redesign, not a separable second scope. |
| D2 Breaking annotation | **PASS** (was FAIL) | The mis-modeled new capability was removed. `specs/lottery-instant-draw-ui/spec.md` now MODIFIES the existing "我的票按 drawState 自助开奖与恢复" requirement (header matches the base spec line 22 exactly) and ADDS the grid/lightbox, filter-tabs, drawn-winnings+debt, and auto-refresh requirements; `specs/async-draw-shared-layer/spec.md` MODIFIES "开奖状态徽章组件" (header matches base line 102 exactly) with `labels` optional + `DEFAULT_LABELS` fallback. proposal Capabilities is now honest (New: none; Modified: both). Regression surface is guarded (new task 8.3). `openspec validate --strict` passes. |
| D3 Decisions covered by tasks | PASS | D1→2.1/2.2; D2→4.3; D3→1.2; D4→4.1 (import from scratchcard); D5→1.1; D6→3.1+7.1; D7→6.x/7.x. No orphan task: task 5 (i18n)→design §8, task 6 (helpers)→§7.3, task 8 (verify)→§9/Migration. |
| D4 Cross-repo consistency | N/A (confirmed) | Truly frontend-only. Every read (`getNftSVG`/`getTicket`/`getDebt`/`pendingPayoutOf`) and write (`requestDraw`/`retry`/`reveal`/`claimDebt`/`claimPayout`) already exists in hooks/ABI; e2e helpers reuse existing `src/app/abi/*.json`. `{flow:'lottery'}` already wired in `mockReveal.js`. No ABI/contract/interface touched → nothing to coordinate. |
| D5 Irreversible / funds risk | PASS | The only funds-relevant surface is the entropy-fee/double-draw trigger, and the change *reduces* risk: the double-lag-safe derivation (now the MODIFIED "我的票按 drawState…" requirement, scenario "请求→刷新窗口不重复开奖") gates the Request-Draw button when `drawState=None` + watch=`requested`, preventing wasted entropy fee. retry/reveal/claim paths are consumed unchanged (no pool-zeroing / burn-mint / pending-advancement logic altered). Failure fallback: actions get toasts + refresh-on-success; reveal is Fortuna-only → e2e presence-only. Adequately constrained. |
| D6 Alternatives recorded | PASS | D1 records two rejected alternatives (derive-from-drawState-only = the current bug; derive-from-watcher-only = misses off-device drawn) with rationale. §10 records "don't relocate chunkedAll". Risks/Trade-offs enumerates 5 constraints (recoverable-only-UI, reveal-needs-Fortuna, top-bonus/payout not reproducible, SVG cost, i18n en-only). |

## Re-review resolution (how the prior D2 FAIL was closed)

Verified against the updated artifacts:

1. **New capability removed; deltas now modify existing capabilities.** The `specs/lottery-my-tickets-ui/` directory is gone. Governance of `/launch/lottery/my-tickets` stays with `lottery-instant-draw-ui`, so there is no longer a second, contradictory description of the same page in the archived base. (fix 1 ✓)
2. **`lottery-instant-draw-ui` MODIFIED delta is well-formed.** Header `### Requirement: 我的票按 drawState 自助开奖与恢复` matches the base spec byte-for-byte. All three original scenarios are retained; the "未开奖发起开奖" scenario is refined to *"drawState=None **且无活跃 watch 条目**"* (no longer contradicting the double-draw guard); two lag-window scenarios added. Four ADDED requirements (grid/lightbox, filter tabs, drawn winnings+debt, auto-refresh) each carry ≥1 WHEN/THEN. (fix 1 ✓)
3. **`async-draw-shared-layer` MODIFIED delta.** Header `### Requirement: 开奖状态徽章组件` matches the base. `labels` is explicitly **optional** with `DEFAULT_LABELS` fallback, with a dedicated backward-compat scenario ("未传 labels 回退默认") covering the `DrawProgress` no-labels caller and the existing badge test. (fixes 2, 3, 4 ✓)
4. **proposal Capabilities corrected.** New = none; Modified = both capabilities. The false "consumed as-is" justification for `DrawStateBadge` is gone; the What-Changes bullet now states the extension is backward-compatible. (fix 2 ✓)
5. **design.md D5 corrected.** Now titled "…optional i18n labels"; states making labels required would break `DrawProgress.jsx:73` + the badge test, and that the en `drawn` default MUST still match `/drawn/i` so sibling lottery e2e `02/03/03b` keep passing. (fix 4 ✓)
6. **Regression guard added (task 8.3).** Explicitly keeps `02/03/03b` green (en drawn label must match `/drawn/i`) and keeps `DrawProgress` + `DrawStateBadge.test.jsx` (no-labels render) passing. (fix 5 ✓)
7. **count/multiple + chunkedAll (spec quality, fix 6 ✓).** The ADDED "已开奖中奖与债务展示" requirement now includes *"票的注数 count 与倍数 multiple SHALL 展示"*; the `chunkedAll` mention is reworded to behavior ("批量有界并发预取") in the requirement text.

`npx openspec validate lottery-my-tickets-redesign --strict` → **valid**.

## Spec quality (post-fix)

- **Testability**: strong. Every requirement carries ≥1 WHEN/THEN scenario; amounts use exact values (`1 GLC`), drawn numbers are per-ball addressable in on-chain order, and the double-lag behavior is expressed observably (Request-Draw button MUST NOT render).
- **Residual minors (non-blocking, optional polish):**
  - The empty / loading / disconnected / not-configured placeholder behavior (preserved in the current `tickets.js` and tested by task 4.4) is no longer captured as its own requirement/scenario in the delta. Consider adding a one-line scenario to "我的票 NFT 卡片网格与放大" so the placeholder states are spec-anchored, not test-only.
  - The pending-payout banner's exact-amount display (`2 GLC`) is covered behaviorally by the existing "领债与兜底分离" scenario + task 4.4, but has no standalone amount scenario. Acceptable as a display detail; add a scenario only if you want the UI↔chain amount pinned at spec level.

Neither residual affects the gate. **Approved.**
