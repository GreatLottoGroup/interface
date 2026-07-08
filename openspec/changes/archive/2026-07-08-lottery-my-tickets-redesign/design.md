## Context

The lottery my-tickets page ([tickets.js](../../../src/app/launch/lottery/my-tickets/components/tickets.js)) already wires ticket enumeration, the async-draw watcher, draw actions, debt reads, and payout — but renders plain text rows and derives status from `drawState` alone. The full, twice-reviewed design (including an independent adversarial pass) lives at [doc/lottery-my-tickets-redesign.md](../../../doc/lottery-my-tickets-redesign.md); this document records the load-bearing decisions. Constraints: pure JS (no TS), wagmi/viem, Vitest+RTL unit tests, Playwright+anvil e2e, next-intl (7 locales, en default), Tailwind v4 token classes. **No contract/ABI change** — all reads/writes already exist.

## Goals / Non-Goals

**Goals:**
- NFT-forward card grid with click-to-enlarge lightbox.
- Clear 待开奖/开奖中/已开奖 status that is correct across the two refresh-lag windows.
- Drawn winnings (numbers/award/top-bonus) + per-ticket debt display and claim.
- Per-state actions (draw/retry/reveal/claim-debt) + pending-payout banner, with toasts.
- Tests that assert on-page numbers AND states against on-chain truth.

**Non-Goals:**
- No contract/ABI/cross-repo changes.
- No changes to `useDrawWatcher`/`useDrawActions`/`useEntropyFee` behavior (consumed as-is).
- No rework of buy-ticket / open-position pages.
- No lazy/virtualized SVG loading (full batch prefetch this pass; noted as a future optimization).

## Decisions

### D1 — Status via a pure `deriveTicketStatus(ticket, watchEntry)` that absorbs the double-lag
`drawState` (from `getTicket`, refreshed on mount/action) and the watcher (localStorage-driven, 5s poll) disagree during two windows. Deriving from `drawState` alone causes a **double-draw** (request→refresh: card re-shows 开奖) and a **stuck 开奖中** (callback→refresh). Decision: a pure function taking both, with priority `drawn (drawState===2 || watch==='drawn') > drawing (drawState===1 || active watch) > pending`. Watch entries are matched by **`tokenId`** (a None ticket's `sequenceNumber` is 0, so seq-matching misses) with keys normalized to `String(tokenId)`.
- *Alternative rejected*: derive from `drawState` only — simpler but is the current bug.
- *Alternative rejected*: derive from watcher only — misses tickets with no local pending entry (e.g. drawn before this device watched them).

### D2 — Auto-refresh when a watched entry flips to `drawn`
Winnings come from the `getTicket` struct, which is otherwise stale until an action. An effect re-reads on the `drawn` transition so results appear without a manual reload (also required for the in-place e2e transition assertion).

### D3 — Product-agnostic `NftSvgImage` + lightbox in `launch/components/`
Mirrors scratchcard's proven `CardSvgImage` (base64 data-URI `<img>`), adds a `createPortal` lightbox (Esc/backdrop/× close, body-scroll-lock). Kept product-agnostic (accepts `src` or `fetchSvg`) so scratchcard can adopt it later; scratchcard's `CardSvgImage` is left untouched this pass.

### D4 — Reuse, don't relocate, `chunkedAll`
`scratchcard/lib/rpcChunk.js` is already imported cross-directory by 6 consumers (incl. `lottery/open-position`). Import it directly; moving it is pure churn/risk (independent review R6).

### D5 — `DrawStateBadge` extended for coarse states + **optional** i18n labels
The badge's keys are `requested/recoverable/drawn/unknown`; the coarse `drawing` would fall through to `unknown`. Extend it to also render `pending`/`drawing`. `labels` stays **optional** with `DEFAULT_LABELS` fallback (add `pending`/`drawing` defaults) — making it required would break the existing no-labels consumers `scratchcard/DrawProgress.jsx:73` and the badge unit test (spec-review D2.3 / independent review R4). TicketCard passes localized `labels`; the `recoverable` "needs action" chip reuses `status='recoverable'`. The en default for `drawn` MUST still match `/drawn/i` so sibling lottery e2e `02/03/03b` keep passing.

### D6 — Drawn numbers rendered per-ball (assertable)
`balls.js` emits undelimited spans, so a concatenated `textContent` is ambiguous for `toHaveText` (independent review R3). Give each drawn ball a `data-testid`/value node and assert per-ball against on-chain `drawNumber` in array order.

### D7 — Tests assert UI ↔ on-chain equality
Existing e2e reads amounts via viem and only checks the page shows `/drawn/i`. This change adds a layer: read the on-chain truth, then assert the DOM shows exactly that (`toHaveText`, not `toContainText`). Deterministic fixtures (`twoFrontWinNumbers` → 1 GLC, `drawNumbersFromSeed`) give exact expected values.

## Risks / Trade-offs

- **[recoverable state only exists for UI-initiated draws]** → the watcher is localStorage-driven; `requestDrawViem` (off-UI) can't produce `recoverable`. Mitigation: the retry e2e drives the draw through the UI, then `markCallbackFailed` + reload (mirrors `16-retry-recovery`). (Independent review R1.)
- **[manual `reveal` needs Pyth Fortuna, absent on anvil]** → e2e asserts the reveal button's presence only, never clicks it; stuck tickets are advanced via retry. Reveal happy-path stays unit-tested.
- **[top-bonus / non-zero pending-payout not reproducible in local e2e]** (fixed-seed can't hit top bonus; GLC has no transfer hook so `payBonus` soft-fail path is unreachable) → these UI↔chain checks are unit-only + empty-state wiring, explicitly noted.
- **[SVG batch cost grows with ticket count]** → bounded-concurrency prefetch now; per-visible lazy fetch is a noted future optimization.
- **[i18n: only en authored]** → deep-merge en fallback renders English for untranslated new keys (no break); other locales added per repo cadence.

## Migration Plan

Frontend-only, no data migration. Ship behind the existing route; no flag needed. Rollback = revert the change (the old `tickets.js` is a single file). Verification gate: `pnpm test:run`, `pnpm lint`, `pnpm build`, and `pnpm e2e` (new spec + updated `00-c`) all green on local anvil.

## Open Questions

- None blocking. Future (out of scope): adopt `NftSvgImage` in scratchcard; per-visible lazy SVG fetch if a single owner's ticket count becomes large.
