// The heavy /launch routes that `next dev` compiles ON FIRST HIT. Shared by:
//   - warm-run.js   (pnpm e2e:fast)     — Node-side fetch warm before handing off to Playwright.
//   - warmup.setup.js (pnpm e2e full)   — a Playwright setup project that warms the SAME routes so
//     no spec eats a cold on-demand compile. A cold compile mid-run shows up as net::ERR_ABORTED
//     ("frame was detached"), a waitForURL timeout, or an element-wait blowup on a client-side
//     (router.push) nav target — the exact flakes that fail specs on a clean codebase.
//
// The launch SHELL (wagmi / rainbowkit / walletconnect) is the expensive compile and is shared by
// EVERY /launch route, so hitting any one warms it for all; the rest pre-compile the per-page
// chunks the specs navigate to — directly via page.goto or indirectly via router.push (e.g. the
// scratchcard buy&draw → my-cards hop, or lottery buy&draw → my-tickets).
export const WARM_ROUTES = [
  // scratchcard
  '/launch/scratchcard/mint-card',
  '/launch/scratchcard/manage-cards',
  '/launch/scratchcard/manage-cards/detail/?tokenId=1',
  '/launch/scratchcard/buy-card',
  '/launch/scratchcard/card/?tokenId=1',
  '/launch/scratchcard/my-cards', // router.push target after buy&draw / draw-held (was uncovered)
  // lottery
  '/launch/lottery/buy-ticket',
  '/launch/lottery/my-tickets',
  '/launch/lottery/open-position',
  // shared / management / misc — spec goto targets that otherwise compile cold mid-run
  '/launch/mine',
  '/launch/vault',
  '/launch/channel',
  '/launch/management/lottery',
  '/launch/management/channel',
  '/launch/management/minttestcoin',
]
