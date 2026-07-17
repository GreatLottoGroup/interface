# Lottery Investment

This page is for **investors**: how to open a position, how to exit, how to claim earnings, and how return and risk are shaped in Great Lotto.

> ⚠️ **Understand the model first**: an investor's deposit is **not "protected principal" — it directly becomes the lottery's prize pool and is meant to be consumed by payouts.** You "lend" your funds to the lottery as its pool and, in return, take the lion's share of the house margin (68% of every sale). **Principal is not protected.**

## 1. Investment *is* the pool

A traditional lottery's pool comes from ticket sales; Great Lotto inverts this — **the pool is pre-funded by investors**. The system runs a unified pool of "a contract house pool + each investor position's pool":

- Each investment mints an **ERC721 investment-position NFT** (symbol GLIP), packaged as one whole, freely transferable.
- Your position pool operates alongside other positions and the contract's own "house pool," sharing revenue and absorbing payouts together by each party's **share**.
- At most **100 positions** may be alive at once.

### What a position records

| Field | Meaning |
|---|---|
| `principal` | Original deposit (for share / cap math; constant) |
| `poolRemaining` | This position's remaining pool, consumed by payouts by share; monotonically decreasing; hitting zero exits the denominator |
| `accruedBenefit` | Accrued but not-yet-claimed revenue share |
| `paidBenefit` | Cumulative accrued share (only for cap judgment; claiming does not reduce it) |
| `benefitCap` | This position's cap (= principal × 130%, fixed at mint) |
| `alive` | Whether it still shares revenue and absorbs payouts |

## 2. How to open a position

Call **`investmentDeposit(token, amount, deadline)`** to deposit and open (an EIP-2612 permit variant does authorize + deposit in one transaction). The deposited amount becomes your position's initial pool `poolRemaining`, and sets your share and benefit cap.

Currencies are USDC / GLC (see [GLC](/docs/glc)).

## 3. Earnings: 68% share · accrue-then-claim · +30% cap

- **68%** of every lottery sale is investor revenue, accrued to your `accruedBenefit` by your current **share** (an accrual model, not a live transfer).
- Claim accrued revenue anytime via **`claimBenefit(positionId)`** (claiming transfers out GLC).
- **Per-position cap = principal × 130%**: when cumulative `paidBenefit` reaches the cap:
  - revenue sharing to that position stops;
  - its remaining pool is swept into the house pool (the platform's revenue obligation is fulfilled);
  - i.e. **net profit is capped at 30% of principal**.
- The share rate and cap are **hard-coded at deployment and not governable** — to protect the economic model's risk profile from being altered by governance actions.

> Revenue accrues by share: the more that sells, the faster your accrual. On transfer, cap progress (`paidBenefit` / `benefitCap`) moves with the position and is **never reset**, preventing "flip to wipe the cap, buy back to earn again" arbitrage.

## 4. How to exit

Call **`investmentRedeem(positionId, deadline)`** anytime to exit and reclaim, in one shot:

- your position's current `poolRemaining` + accrued-but-unclaimed `accruedBenefit`;
- the position NFT is then burned.

Exit is paid in GLC (convertible to stablecoin). Exit strictly touches **only your position's funds** — never other positions or the house pool.

## 5. Return & risk profile

- **Not principal-protected**: the pool exists to pay out; an extreme run of wins consumes your position's pool, shrinking the pool portion (`poolRemaining`) you can reclaim (reclaimed at exit together with your accrued-but-unclaimed `accruedBenefit`).
- **Capped upside**: net profit is capped at 30% of principal — **once the cap is hit, sharing stops and the position's remaining pool is swept into the house pool, not returned to the investor**; redeeming after the cap therefore returns only the accrued-but-unclaimed benefit.
- **Return tracks sales volume**: the share is 68% of sales, accrued continuously. Because it accrues as sales happen, even if the pool is later drained you have usually accumulated substantial share by then — the real risk is closer to **"slow payback / doesn't sell"** than "losing principal."
- The **jackpot's 40% cap** structurally keeps 60% in any pool, preventing a single jackpot from emptying it.

## 6. Solvency guarantee

The contract maintains an off-chain-verifiable solvency invariant:

```
Σ positions' poolRemaining + Σ positions' unclaimed share + house pool + pending payouts ≤ contract GLC balance
```

It is enforced after every collect, draw, revenue share, redeem, and debt settlement — a violation reverts, ensuring the contract can always honor its booked liabilities.
