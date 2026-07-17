# Lottery

Great Lotto is a decentralized "instant" 6+1 number lottery. You pick your numbers and buy a ticket; **each ticket is its own NFT, and you draw it yourself, whenever you like** — no scheduled draw time. The randomness comes from Pyth Entropy V2: unpredictable and unmanipulable.

This page is for players: **how to buy** and **how to draw**.

## 1. Picking numbers

The game is **6+1**: pick 6 from 46 (front / blue) and 1 from 16 (back / red).

- **Blue balls**: choose from 1–46. You may pick more than 6, which buys every 6-of-those combination at once.
- **Red balls**: choose from 1–16. You may pick more than 1, combined with every blue combination.
- **Anchor numbers**: clicking a blue number twice makes it an "anchor" — every combination must contain it. Each group may hold 0–5 anchors.

A group's **line count** (how many bets it contains) is the number of combinations:

```
lines = C(non-anchor blues, 6 − anchors) × C(reds, 1)
```

### Multiple groups & multipliers

- You can buy **multiple groups** in one ticket; total lines is the sum. A single ticket holds up to **50 groups**.
- You can buy a **multiplier** (up to 100×). Winnings (including the jackpot) scale with the multiplier.

## 2. Price & currency

- Price: **1 USD-equivalent stablecoin** per line.
- Currencies: the stablecoin **USDC** and the platform wrapper **GLC**. Paying in USDC wraps it 1:1 into GLC for settlement; prizes are paid in GLC. GLC can be used to buy again or redeemed 1:1 back to USDC. See [GLC](/docs/glc).

## 3. Drawing

A draw is an **asynchronous, two-phase** flow (randomness comes from an off-chain Pyth Provider):

1. **Request**: you submit the draw transaction with an entropy fee (`msg.value`). You can draw a ticket you already hold (`requestDraw`), or buy-and-draw in one transaction (`issueTicketAndDraw`).
2. **Callback**: the Pyth Provider calls back a few blocks later with the random number.
3. **Auto-settle**: the contract derives the winning numbers (6 distinct 1–46 up front, 1 of 1–16 in back) and **pays the current NFT holder automatically** inside the callback.

All number groups in one ticket share a single random draw. For the mechanics, see [Draws & Randomness](/docs/draw-mechanism).

### If the callback never comes

If Pyth stays silent past a timeout (default 1 hour) or the callback fails, you call `retryRequest` to **pay a fresh entropy fee** and re-trigger the request. A late old request is ignored (its sequence number no longer matches).

## 4. Winning tiers & odds

The tier depends on how many blues you match × whether you match the red, settled per line and scaled by the multiplier:

| Blue | Red | Prize | Odds |
|---|---|---|---|
| 0 | 1 | $2 | 1/39 |
| 1 | 1 | $2 | 1/38 |
| 2 | 0 | $1 | 1/7.29 |
| 2 | 1 | $5 | 1/109 |
| 3 | 0 | $2 | 1/50 |
| 3 | 1 | $50 | 1/758 |
| 4 | 0 | $50 | 1/854 |
| 4 | 1 | $500 | 1/12,809 |
| 5 | 0 | $1,000 | 1/41,630 |
| 5 | 1 | $5,000 | 1/624,454 |
| 6 | 0 | $50,000 | 1/9,991,273 |
| 6 | 1 | **Jackpot** | 1/149,869,104 |

- **Overall win rate ≈ 22.07%** (any prize on one line, ≈ 1 in 4.53).
- Regular-prize RTP ≈ **52.69%** (the jackpot is separate and not counted here).

## 5. Where prizes come from

Unlike a traditional lottery where the pool comes from ticket sales, Great Lotto's **pool is pre-funded by investors** (their deposit *is* the pool). As a result:

- **Regular prizes never fail**: even if the pool is momentarily short, the draw still succeeds; the shortfall is recorded as a **claimable debt** that travels with the NFT.
- **Jackpots are double-capped**: a single jackpot is at most 40% of the currently payable pool, and at most "$60M × jackpot lines" — guaranteeing any pool keeps 60% and can't be emptied in one hit.
- To learn who funds the pool and how they profit, see [Lottery Investment](/docs/lottery-position).

## 6. Things to know

- **No refunds**: ticket principal is never refunded under any circumstance (including Pyth going permanently silent).
- **Entropy fee**: the cost of the randomness service (like L2 gas). Non-refundable; any overpayment is returned automatically. Each `retryRequest` pays it again.
- **The NFT is the receipt**: tickets are ERC721 NFTs, freely transferable; transferring moves the draw right and any pending debt.
