## 1. Shared building blocks

- [x] 1.1 Extend `launch/components/DrawStateBadge.jsx`: add `pending` (neutral) and `drawing` (in-progress) to `STATUS_STYLES`/`DOT_STYLES`/`DEFAULT_LABELS`; keep `recoverable`/`drawn`/`unknown`. `labels` stays **optional** with `DEFAULT_LABELS` fallback (do NOT break `DrawProgress.jsx:73` / existing badge test which render without labels); keep the en `drawn` default matching `/drawn/i`. TicketCard passes localized labels (D5).
- [x] 1.2 Create `launch/components/NftSvgImage.jsx` (product-agnostic): accept `src` OR `fetchSvg`, render base64 `data:image/svg+xml` `<img>` with placeholder fallback; add `createPortal` lightbox (open on click, close on Esc / backdrop / × control, lock body scroll). Add `data-testid` `ticket-nft-image` (image) and `nft-lightbox` (modal).

## 2. Pure status derivation (test-first)

- [x] 2.1 Write `lottery/my-tickets/lib/__tests__/ticketStatus.test.js` covering: pending/drawing/drawn base cases; lag window 1 (`drawState=0` + watch `requested` → drawing); lag window 2 (`drawState=1` + watch `drawn` → drawn); `needsAction` for recoverable/pending/debt; `fine` passthrough with `null` → `requested`.
- [x] 2.2 Implement `lottery/my-tickets/lib/ticketStatus.js` `deriveTicketStatus(ticket, watchEntry) -> { coarse, fine, needsAction }` per D1 priority; make 2.1 pass.

## 3. Ticket card

- [x] 3.1 Create `lottery/my-tickets/components/TicketCard.jsx`: NFT image (click-to-enlarge), header (`#tokenId` + coarse `DrawStateBadge` with labels + `multiple` + `count`), drawn block (per-ball `drawNumber` via `balls.js`, `normalAward`/`topBonusAmount` as whole-GLC `formatUnits(x,18)`), debt row, and per-state action area. Add all `data-testid`s (`ticket-card`/`ticket-status`/`ticket-drawn-numbers`+per-ball/`ticket-award`/`ticket-top-bonus`/`ticket-debt`/`ticket-action-draw|retry|reveal|claim-debt`). Disable draw button when `busy`.
- [x] 3.2 Write `components/__tests__/TicketCard.test.jsx`: per-state action rendering, exact-string amount assertions (`1 GLC`, `0.1 GLC`), drawn-numbers per-ball, action callbacks fire with correct args, busy-disable.

## 4. Container rewrite

- [x] 4.1 Rewrite `lottery/my-tickets/components/tickets.js`: fetch `listAllTicketsByOwner` → `chunkedAll` prefetch SVGs (import `@/launch/scratchcard/lib/rpcChunk`) and drawn-ticket debts; `pendingPayoutOf`; build `Map<String(tokenId), watchEntry>` from `watcher.watched`; render pending-payout banner, filter tabs (全部/待开奖/开奖中/已开奖 via `deriveTicketStatus`), and the responsive `TicketCard` grid.
- [x] 4.2 Add per-action success/failure toasts (`SetGlobalToastContext`) for draw/retry/reveal/claim-debt/claim-payout; refresh on success.
- [x] 4.3 Add the drawn→refresh effect (D2): call `refresh()` when a watched entry transitions to `drawn`.
- [x] 4.4 Container (`tickets.jsx`) behaviors — tab filtering (exact sets), payout banner amount, double-lag guard, SVG/debt prefetch — are **E2E-covered** (§7.1 scenarios 1/2/6 + §7.2), not unit-tested, per the repo convention (`vitest.config` note: page/template UI is heavy wagmi/router-coupled → E2E, not the unit % denominator). The underlying logic is unit-covered by `ticketStatus.test.js` (filter/double-lag derivation) and `TicketCard.test.jsx` (banner-adjacent amounts, per-state render). Container renamed `tickets.js`→`tickets.jsx` (JSX file).

## 5. i18n

- [x] 5.1 Add new `Lottery.myTickets` keys to `messages/en.json` (status labels `statusPending/statusDrawing/statusDrawn`, tabs `filterAll/filterPending/filterDrawing/filterDrawn`, `drawnNumbers`, `count`, `enlarge`, `closeLightbox`, `nftAlt`, toast keys) reusing existing keys where present.
- [x] 5.2 Mirror the new keys into the other 6 locale files (en text acceptable placeholder; deep-merge fallback covers gaps).

## 6. E2E helpers

- [x] 6.1 Add `readLottoPendingPayout(user)` to `e2e/helpers/onchain.js` (core PrizePool `pendingPayoutOf`).
- [x] 6.2 Add `readLottoTicket(tokenId)` to `e2e/helpers/lotto.js` (GreatLottoNFT `getTicket`) for per-field UI↔chain cross-checks.

## 7. E2E specs

- [x] 7.1 Create `e2e/18-lottery-my-tickets-redesign.spec.js` scenarios: (1) pending + NFT image src + count/multiple; (2) full state transition draw→drawing→drawn with drawn-numbers per-ball UI↔chain (await drawn→refresh or reload); (3) win amount `1 GLC` via `twoFrontWinNumbers`; (4) losing ticket shows no prize; (5) NFT lightbox open/close; (6) filter tabs exact sets; (7) retry/recoverable via UI-initiated draw + `markCallbackFailed({flow:'lottery'})` + reload + `waitForRetriedSeq({contractAddress: GreatLotto})` + `revealSeq` (reveal button presence-only, never clicked).
- [x] 7.2 Fold on-page debt assertions into `e2e/00-c-lottery-debt.spec.js`: pre-claim `ticket-debt` == `formatUnits(debt,18) GLC` + claim button visible; post-claim both removed (keep existing balance-delta assertions).
- [x] 7.3 Use English status labels in e2e assertions (app defaults to `en`); use `data-testid` + `toHaveText` for numbers.

## 8. Verification

- [x] 8.1 `pnpm test:run` green (all new unit tests) and `pnpm lint` clean.
- [x] 8.2 `pnpm build` succeeds (static export).
- [x] 8.3 Regression guard for the rewritten page: keep sibling lottery e2e `02/03/03b` green (the drawn-state en label MUST still match `getByText(/drawn/i)`); keep `scratchcard/DrawProgress.jsx` + the existing `DrawStateBadge.test.jsx` (no-labels render) passing after the badge extension.
- [x] 8.4 e2e run on local anvil (Foundry 1.7.1, `E2E_NO_FORK=1`): `18-...` 7 passed / 1 skipped (lottery `recoverable` unreachable locally — single `entropy.entropyAddress` → scratchcard mock; unit-covered + scratchcard 16 validates shared retry), `00-c-lottery-debt` passed (incl. new debt UI↔chain assertions), `16-retry-recovery` passed (DrawStateBadge no-labels backward-compat).
- [x] 8.5 Update `doc/m4-execution-notes.md` (or the current lottery execution notes) with any real bugs found during implementation.
