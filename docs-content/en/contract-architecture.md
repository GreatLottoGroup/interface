# Architecture & Dependencies

The protocol spans three repositories — **infrastructure**, **GreatLottoCore** (lottery), and **ScratchCard** — whose contracts call each other in layers. The diagram below shows the call / dependency relationships between the main contracts (arrow = caller → callee).

![Contract call / dependency graph](/docs-assets/contract-deps.svg)

> The diagram and lists below focus on core calls and fund flow; read-only dependencies are not drawn — e.g. the entry contracts `GreatLotto` / `ScratchCard` call `GreatLottoCoin.checkToken` to validate the payment-token whitelist (no funds move; funds always route through `PrizePool`).

## Layers

- **External**: `Pyth Entropy V2` (off-chain VRF randomness) and `USDC` (the underlying stablecoin, ERC-20).
- **Entry**: `GreatLotto` / `ScratchCard` — the user transaction entry points that request draws and drive settlement.
- **Pool**: `PrizePool` (one per product) — holds funds, settles prizes, splits revenue.
- **NFT**: `GreatLottoNFT` (ERC-721) / `InvestmentPosition` (ERC-721 — the investment position is also an NFT) / `ScratchCardNFT` (ERC-6909, Card + Ticket in one).
- **Infrastructure**: `GreatLottoCoin` (GLC, ERC-20) / `SalesChannel` (channel ledger) / `SalesVault` (ERC-4626) — **shared by both products**.

> Contracts that integrate a token standard are tagged with it in the diagram: ERC-20 (GLC / USDC), ERC-721 (GreatLottoNFT / InvestmentPosition), ERC-6909 (ScratchCardNFT), ERC-4626 (SalesVault).

## Lottery (GreatLotto) calls

- `GreatLotto` → `Pyth Entropy`: request draw randomness; settle automatically in the callback.
- `GreatLotto` → `GreatLottoNFT`: mint / manage ticket NFTs.
- `GreatLotto` → `PrizePool`: collect, settle regular / jackpot prizes, record debt.
- `PrizePool` → `InvestmentPosition`: mint / manage investment-position NFTs.
- `PrizePool` → `GreatLottoCoin`: mint GLC 1:1 on payment (foreign-token / USDC path; paying directly in GLC transfers instead of minting).
- `PrizePool` → `SalesChannel`: channel revenue accounting (`creditChannel`).
- `PrizePool` → `SalesVault`: inject sales profit (raising the vault's net value).

## Scratch Card (ScratchCard) calls

- `ScratchCard` → `Pyth Entropy`: request draw randomness; mint tickets & pay in the callback.
- `ScratchCard` → `ScratchCardNFT`: `createCard` / `mintCard` / `burnCardForDraw` / `mintTickets`.
- `ScratchCard` → `PrizePool`: `collectForIssue` / `collectForBuy` / `payBonus`.
- `PrizePool` → `GreatLottoCoin` / `SalesChannel` / `SalesVault`: same as the lottery (mint GLC, channel revenue, sales vault).

## Infrastructure

- **GreatLottoCoin (GLC)**: wraps `USDC` 1:1 into the unified settlement token, minted by each `PrizePool` as a PARTNER; any holder can redeem back to USDC 1:1 anytime.
- **SalesChannel**: channel registry + revenue-escrow ledger; `PrizePool` credits, channel partners withdraw.
- **SalesVault**: an ERC-4626 sales-profit vault; `PrizePool` transfers GLC in to raise net value, share holders withdraw at net value.

## Permissions (PARTNER_CONTRACT_ROLE)

Cross-contract calls are authorized via **PARTNER_CONTRACT_ROLE**, which is **granted to contracts only, never to EOAs** — the caller must hold the callee's role:

- `GreatLottoCoin` / `SalesChannel` grant the role to **both `PrizePool`s** (so they can mint GLC and credit channels).
- `GreatLottoNFT` grants it to `GreatLotto`; `InvestmentPosition` grants it to the lottery `PrizePool`.
- `ScratchCardNFT` grants it to `ScratchCard`; `PrizePool` grants it to the matching entry contract.
- `SalesVault` has **no** PARTNER role (it only receives transfers + the owner's `adminMint`); `Pyth Entropy` is an external contract outside this permission system.

> For each contract's interface, see its dedicated page in this section (it lists only the methods **declared in that contract**; standard methods inherited from OpenZeppelin — e.g. ERC-20 `transfer`/`approve`, ERC-4626 `deposit`/`redeem` — follow their respective standards and are not repeated).
