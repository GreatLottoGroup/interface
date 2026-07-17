# Issuing Scratch Cards

This page is for **creators (issuers)**: how to issue a scratch card, how to pause and stop it, and how sales revenue is shaped and withdrawn.

The creator's role: **issue a card, pre-fund its entire prize pool once, and earn a share of sales.**

## 1. What a card is made of

Call `issueScratchCard(IssueParam)` to issue, receiving a globally unique `tokenId`. Core fields:

| Field | Meaning |
|---|---|
| `name` / `image` / `description` | Card face text & image (rendered as on-chain SVG) |
| `hue` | Face base hue (0–359; 0 = auto-derived), immutable after issue |
| `price` | Unit price (USD-equivalent, whole-token) |
| `quantity` | Total supply of this card |
| `awards` | **Prize structure**: `[[amount, count], ...]` |
| `payToken` | Settlement token (USDC or GLC, must be whitelisted) |

### Prize structure & constraints

`awards` is a set of `[amount, count]` pairs, e.g. `[[100,1],[10,5],[1,50]]` = "1 top prize of 100, 5 of 10, 50 of 1".

- **Total prize** = `Σ(amount × count)`.
- **Blanks required**: total prize count must be strictly less than supply (`Σcount < quantity`), guaranteeing blanks exist so the creator has margin.
- **Tier cap**: up to **20** tiers; each amount and count must be > 0.

## 2. Pre-funded pool (funding at issue)

**At issue time you must fund the card's entire total prize into the pool at once.** The pool comes neither from later sales nor from third parties — it is a **prepayment of your own funds**:

- The issue transaction pulls the total prize from your account into that card's dedicated pool ledger.
- An EIP-2612 permit variant `issueScratchCardWithSign` does authorize + issue in one transaction.
- The approve / permit spender is the standalone **PrizePool contract** address (not the main contract).

So every card is fully funded from birth — whether a buyer can be paid depends **only on your prepayment at issue**, not on later sales.

### You set the RTP

```
RTP = total prize / (unit price × total supply)
```

- A higher RTP is more attractive to buyers but compresses your margin; you price freely.
- Because the draw algorithm guarantees **exact pool zeroing when sold out**, a fully-drawn card pays out **exactly the total prize** — no more, no less.
- Once sold out and fully drawn, your margin ≈ `net sales share − total prize` (net share below, ≈ 90% of sales).

## 3. Sales revenue: split & withdrawal

Every **purchase** splits three ways with a **sum of exactly 100%** (prizes are not deducted from sales — they come from your pre-funded pool):

| Destination | Rate | Delivery |
|---|---|---|
| Sales channel share | **5%** | Pushed instantly to the channel carried at purchase; merged into platform profit if none |
| Platform sales profit | **5%** | Pushed instantly into the SalesVault |
| **Creator net share** | **≈ 90%** | **Accrued per card**, withdrawn by you |

### Withdraw your share (pull payment)

A buyer's purchase **does not auto-pay you** — your net share is accrued per card id and held in the PrizePool contract:

- Call **`withdrawCreator(tokenId)`** to withdraw **that card's** accrued-but-unwithdrawn share (`accrued − withdrawn`).
- **Per-card granularity**: multiple cards are withdrawn one by one; authorized as "must be that card's creator."
- Views: per-card `creatorPendingOf / creatorAccruedOf / creatorWithdrawnOf(tokenId)`; global `creatorTotalAccrued / creatorTotalWithdrawn`.
- **Decoupled from stop**: stopping a card refunds the **pool**, not your share ledger; after stopping you can still `withdrawCreator` your sold shares.

## 4. Lifecycle: Active → Paused → Stopped

| State | Meaning | Allowed |
|---|---|---|
| **Active** | On sale | Buy, draw |
| **Paused** | Paused | **Blocks new purchases only**; already-bought cards can still draw |
| **Stopped** | Terminated | No buy, no draw; remaining pool refunded to creator |

- `pauseCard` / `unpauseCard`: pause / resume sales. **Pausing affects only new purchases and does not block in-flight draws / retries.**
- `stopCard` terminates a card with **strict preconditions**: must already be Paused, with **no supply on sale** (`totalSupply == 0`) and **no pending draws** (`pendingCount == 0`). Once met, it flips to stopped and refunds the card's **remaining pool** to you.
- The face is rendered on-chain by a standalone SVG contract, whose logic the admin can hot-swap/upgrade without migrating the NFT.

## 5. Things to know

- Once a buyer's draw is pending, you cannot force-stop that card via stopCard — it must move forward first (or the card must otherwise reach a stoppable state).
- The "channel 5% + platform 5%" mechanics are detailed in [Sales Channels](/docs/channel); the platform's 5% enters an ERC4626 vault that appreciates by share.
