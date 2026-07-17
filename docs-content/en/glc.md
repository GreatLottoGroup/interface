# GLC

**GLC (GreatLottoCoin) is the platform's unified settlement token.** It is a standard ERC-20 (with EIP-2612 Permit), 18 decimals, value-pegged at **1 GLC = 1 unit of the underlying stablecoin** (currently 1 USDC). All buying, prizes, revenue shares, and refunds are denominated and settled in GLC.

This page is for users: the **wrapping mechanism** — why GLC exists, how to convert, and its safety guarantee.

## 1. Why GLC exists

The platform takes external stablecoins (currently USDC, 6 decimals) as the deposit asset. If every business contract handled stablecoin decimals and approval paths directly, logic would be duplicated and the error surface would grow. GLC **decouples** "which stablecoin is received" from "how business logic accounts":

- Business logic only ever faces a **single 18-decimal** GLC; stablecoin differences are handled in one place.
- Supported stablecoins can be extended via a whitelist without changing business logic.

GLC itself is **non-yield-bearing and never rehypothecated** — it does exactly one job: wrap stablecoins into a unified accounting unit.

## 2. How to convert: 1:1 wrap & redeem

### Mint on payment (happens automatically when you buy)

When you pay with USDC to buy a ticket / scratch card, the business contract pulls your USDC into the GLC contract and mints **equivalent GLC** for settlement. You don't do this manually — the front end handles it in one step (and with an EIP-2612 signature, without a separate approve).

### Redeem 1:1 anytime

Any GLC holder can call `withdraw(token, amount)` to burn GLC and get back the same value in a whitelisted stablecoin:

- The amount back is **1:1 in value** with the GLC burned (only decimal precision differs: USDC 6, GLC 18).
- Requires the contract to hold sufficient reserve of that stablecoin (otherwise it reverts with insufficient balance).
- GLC is therefore a wrapper that is **always 1:1 redeemable**.

Prizes, revenue shares, and refunds are all paid in GLC; you can reuse GLC to buy again or convert it back to a stablecoin anytime.

## 3. Precision & conversion

GLC accounts internally in 18 decimals; underlying stablecoins are usually 6. Same value, different precision:

- `1 GLC` (`1e18` wei) ↔ `1 USDC` (`1e6` wei).
- The UI formats each by its own decimals, so the "1" you see is 1 USD-equivalent.

## 4. Safety guarantee: full backing

GLC's core invariant is **full backing**:

> The total reserve of all whitelisted stablecoins, converted to GLC terms, is always ≥ the circulating supply of GLC.

That is, **every circulating GLC is backed by ≥ 1 unit of stablecoin reserve.** Three paths jointly maintain this: receive-then-mint (`mint`), burn-then-pay (`withdraw`), and mint-only-the-surplus to the admin (`recover`) — never allowing uncollateralized issuance.

The governance surface is deliberately minimal: GLC has **no pause, no blacklist, no arbitrary minting** — the admin's only fund-side privilege is recovering "already-received but unbacked" surplus reserve, which cannot break full backing.

## 5. Things to know

- Production currently supports only **USDC** as the underlying stablecoin; supported tokens are fixed at deployment and changing them requires redeployment.
- GLC's value depends on the underlying stablecoin's (USDC's) stability and redeemability; a depeg / freeze of the underlying propagates to GLC.
