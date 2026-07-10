status: approved
reviewed-at: 2026-07-10 12:57:57 CST
reviewer: independent 方案 review gate (did not author)
change: scratchcard-draw-reveal-redesign (interface)

# 方案 Review — scratchcard-draw-reveal-redesign

Independent, evidence-based review. Every load-bearing design claim was spot-checked
against the real source under `src/app/launch/scratchcard/` (and shared `lib`/`hooks`/`components`).

## 6-Dimension Verdict

| Dim | Verdict | Evidence |
|-----|---------|----------|
| **D1 Scope 单一** | PASS | One coherent objective: redesign the scratchcard draw/reveal experience (purchase-page slimming, my-cards+my-tickets merge into a 3-state hub, DrawGate scratch gesture, status gating, auto-tab, NFT display). The nav delta (remove my-tickets tab) is a forced consequence of the merge, not a separate concern. Large but cohesive; Non-Goals are explicit (§Goals/Non-Goals). |
| **D2 Breaking 标注** | PASS | "Pure frontend, no contract/ABI/cross-repo" verified true: every data source the design leans on already exists — `draw`/`buyAndDraw`/`getCardOverview`/`invalidateContractReads` (ScratchCard.js), `balanceOfCards`/`balanceOfTickets`/`getTicket`→`{...ticket,card}`/`getNftSVG` (ScratchCardNFT.js), `pendingPayoutOf`/`claimPayout` (ScratchCardPrizePool.js), `addPending` (pendingDraws.js). No ABI file touched. MODIFIED headers are **exact** baseline copies (`My Card 内嵌 in-flight 恢复`, `My Ticket 内嵌待领取` in draw-recovery; `刮刮卡子导航拆分 Mine + 路由改名` in navigation) → archiver will match & replace cleanly, no detail lost. ADDED requirements are genuinely new (no baseline collision). All requirements carry ≥1 scenario. |
| **D3 决策覆盖 tasks** | PASS | Every Decision maps to a task: 三实体分桶→1.5/2.1-2.3; D1→3.3; D2/纯手势探测器→4.4; 幂等守卫→4.4+8.1; buyAndDraw 落库→3.3+6.4; 状态门禁→4.2+8.2; 自动切 tab 有条件→6.1/6.3; forget 晚于票确认→6.2; 共享 QuantityStepper→3.5. No task lands on something design never mentioned (5.3 二级筛选=D6; 2.4 PendingPayouts=§6.2; e2e=§10.2). |
| **D4 跨仓一致性** | N/A | No interface touched (ABI / IScratchCardNFT / GLC / EntropyConsumerBase all untouched). Confirmed pure-frontend, so no coordinating cross-repo change is needed. |
| **D5 不可逆/资金风险** | PASS | Draw pays non-refundable entropy fee + burns Card at request. Design explicitly protects: (F7) `submittedRef` at-most-once guard verified necessary — `ScratchOverlay.triggerReveal` fires `onReveal` inside a `setRevealed` updater (non-pure, StrictMode double-fire real), preventing double fee + double burn; (F9) paused/stopped gating verified needed — current my-cards `page.js:317` renders the draw WriteBtn unconditionally, `burnCardForDraw` would revert; (F11) forget-after-confirm verified against lottery `tickets.jsx:152-153` which does forget-FIRST — design correctly argues scratchcard must NOT copy it (no ALL-filter fallback → settled seq would fall into a no-bucket gap); (F12) buyAndDraw persist-null soft-fallback to `?tab=drawn`. Failure/reject path writes no pending → no phantom Drawing entry. |
| **D6 替代方案** | PASS | Decision Log table (D1-D8) each carries a 备选/说明 column; narrative decisions record rejected options with rationale (单列表推导不适用 / N 个逐张刮层 / 给 ScratchOverlay 加 reset prop 违反 Non-goal / 不照搬彩票 drawState===NONE GC). |

## Overall: approved

All 6 dimensions PASS (D4 N/A). No FAIL, so no needs-revision. The design has already
absorbed a prior adversarial code-review pass (14 F-items), and each F-claim I spot-checked
holds against the current source.

## Recommended (non-blocking) clarifications

These do NOT gate approval; fold into implementation notes:

1. **DrawGate persist-null symmetry (design §6.3 / tasks 4.5).** The buyAndDraw path has an
   explicit `persistPendingFromReceipt === null` fallback (F12), but the DrawGate success path
   (§6.3 code sample + task 4.5) does not. Since the Card is already burned + fee paid at that
   point, a null persist drops the seq from localStorage tracking. It self-heals via the drawn
   tab (on-chain tickets), so it is NOT a fund-loss bug — but the design should state the
   symmetric fallback explicitly (e.g. "on null persist, still `invalidateContractReads` +
   `setFilter('drawing')`/soft-toast; the minted ticket surfaces in drawn regardless").
   Suggest adding one sentence to design §6.3 and a note on task 4.5.

2. **spec wording nit — `drawnKey 自动刷新正确性`, Scenario "不做不安全自动 GC".** The THEN
   "不自动删除；仅提供手动 forget（除非同时满次 exists=false 静默删除）" is internally
   contradictory (says both "never auto-delete" and "unless silently delete"). Tighten to match
   §7 F13 (no auto-GC; manual forget only). Cosmetic; does not affect archive matching.

3. **Open Question left open (design §Open Questions).** The "回调完成自动切 drawn" guardrail
   (conditional vs literal-unconditional) is flagged as awaiting confirmation. The change ships
   the conditional护栏 (F6), which is the safer default — fine to proceed, just confirm the
   product intent before P4 so e2e task 9.6 asserts the intended behavior.
