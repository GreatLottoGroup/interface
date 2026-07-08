## Why

The lottery "my-tickets" page ([tickets.js](../../../src/app/launch/lottery/my-tickets/components/tickets.js)) already wires all data and draw actions, but renders plain text rows — no NFT visual, scattered status, and winnings/debt crammed into one line. It also carries a latent correctness bug: status is derived purely from `drawState`, so the request→refresh window can re-show the 开奖 button on an in-flight ticket (double-draw / wasted entropy fee) and the callback→refresh window can leave a drawn ticket stuck showing 开奖中. Users need a clear, NFT-forward ticket list that shows status, winnings, and debt, and offers the right action per state.

Full reviewed design (twice-reviewed, incl. an independent adversarial pass): [doc/lottery-my-tickets-redesign.md](../../../doc/lottery-my-tickets-redesign.md).

## What Changes

- **NFT display**: each ticket renders its on-chain SVG (`nft.getNftSVG`) in a responsive card grid; clicking opens an enlarge lightbox.
- **3-state status**: 待开奖 / 开奖中 / 已开奖, derived by a new pure `deriveTicketStatus(ticket, watchEntry)` that **absorbs the `drawState`↔watcher double-lag** (matches watch entries by `tokenId`, treats `watch==='drawn'` as drawn and any active watch as drawing) — fixing the double-draw / stuck-state bug.
- **Winnings + debt on drawn tickets**: 开奖号码 (`drawNumber[7]`), `normalAward`, `topBonusAmount`, and per-ticket debt (`pool.getDebt`) with clear formatting (whole-GLC `formatUnits(x,18)`, no dust).
- **Action area** per state: 开奖 (`requestDraw`) / 重试 (`retry`) / 手动开奖 (`reveal`) / 取回债务 (`claimDebt`), plus a top 待领付款 banner (`pendingPayoutOf` → `claimPayout`). Actions gain success/failure toasts (currently silent).
- **Status filter tabs**: 全部 / 待开奖 / 开奖中 / 已开奖.
- **Auto-refresh on draw completion**: re-read `getTicket` when a watched entry flips to `drawn`, so results appear without a manual reload.
- **Shared piece**: `DrawStateBadge` extended to support the coarse `pending`/`drawing`/`drawn` states with **optional** localized labels (backward-compatible: unchanged `DEFAULT_LABELS` fallback so `scratchcard/DrawProgress` and the existing badge test keep working); a product-agnostic `NftSvgImage` (SVG + lightbox) added under `launch/components/`.
- Not a breaking change; **no contract/ABI changes** — all data and actions already exist on-chain.

## Capabilities

### New Capabilities
<!-- none — the my-tickets page is already governed by lottery-instant-draw-ui; this change modifies that capability rather than introducing a new one -->

### Modified Capabilities
- `lottery-instant-draw-ui`: MODIFY "我的票按 drawState 自助开奖与恢复" — status now derived from `drawState` **+** watcher (matched by tokenId, double-lag-safe) with the Request-Draw button gated while in-flight (double-draw guard). ADD requirements for the NFT card grid + lightbox, status filter tabs, drawn winnings + debt display, and auto-refresh on draw completion. (The "我的页精简为票列表" requirement is unchanged.)
- `async-draw-shared-layer`: MODIFY "开奖状态徽章组件" — `DrawStateBadge` also renders `pending`/`drawing`; accepts an **optional** `labels` map with `DEFAULT_LABELS` fallback (backward-compatible for existing consumers).

## Impact

- **Rewritten**: `src/app/launch/lottery/my-tickets/components/tickets.js` (container).
- **New**: `lottery/my-tickets/components/TicketCard.jsx`, `lottery/my-tickets/lib/ticketStatus.js`, `launch/components/NftSvgImage.jsx`.
- **Modified**: `launch/components/DrawStateBadge.jsx` (coarse states + labels); `messages/*.json` (7 locales, new keys).
- **Reused (unchanged)**: `useDrawWatcher`, `useDrawActions`, `useEntropyFee`, `GreatLottoNft`/`PrizePool`/`GreatLotto` hooks, `components/balls.js`, `scratchcard/lib/rpcChunk.js` (`chunkedAll`, imported cross-dir — not moved).
- **Tests**: new Vitest unit tests (`ticketStatus`, `NftSvgImage`, `TicketCard`, `tickets` container); new e2e `e2e/18-lottery-my-tickets-redesign.spec.js` + on-page number/state assertions folded into `e2e/00-c-lottery-debt.spec.js`; e2e helper additions (`readLottoPendingPayout`, `readLottoTicket`).
- **No contract, ABI, or cross-repo impact.**
