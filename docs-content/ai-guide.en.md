# GreatLotto Protocol — AI Usage Guide

> A self-contained reference for AI assistants: what GreatLotto is, how a user plays each game, the economics, and the live contract addresses. For deeper detail follow the linked docs.

## What it is

GreatLotto is a trust-minimised, on-chain protocol with two games that share one settlement layer (GLC stablecoin), one randomness source (Pyth Entropy V2), one sales-channel fee system, and one sales vault:

- **Lottery** — a pick-6+1 instant lottery. Each ticket is an NFT; the holder draws it anytime. Prize pools are pre-funded by investors.
- **Scratch Cards** — anyone can issue a card with custom prize tiers; buyers scratch and reveal on-chain.

Draws are asynchronous two-phase (request → Pyth callback) and settle automatically. Deployed on Base, Arbitrum, Optimism and Unichain.

## How to play (user flows)

### Buy & draw a lottery ticket
1. Pick 6 numbers from the front zone (1–46) and 1 from the back zone (1–16); optionally buy multiple number sets (≤50) and a multiplier (≤100×).
2. Pay in USDC or GLC (1 USD equivalent per bet). EIP-2612 permit is used when the token supports it.
3. Draw: submit the draw tx with an entropy fee; a Pyth callback settles it and pays any prize to the current NFT holder.
4. If Pyth does not respond (timeout/failure), call `retryRequest` with a fresh entropy fee. Ticket principal and entropy fees are non-refundable.

### Buy & scratch a card
1. Browse issued cards; each shows its prize tiers and pool.
2. Buy a card (USDC/GLC). Scratch to draw — a Pyth callback mints a result ticket (prize amount, possibly 0).
3. Non-refundable; a timeout/failure is advanced only by `retryRequest`.

### Invest in a lottery prize pool
Investors pre-fund the pool and earn a share of every sale. See /docs/lottery-position.

### Become a sales channel
Register a channel in one contract call to get a channel id, then attribute sales with a `?chn=` link or the `channelId` parameter. Earn a fixed 5% on every sale, claimable on-chain (pull payment). See /docs/channel.

## Economics (summary)

- Lottery: overall win rate ≈ 22.07%; normal-prize RTP ≈ 52.69% (jackpot excluded). Pools are investor-funded; normal prizes never fail (shortfalls recorded as claimable debt); jackpot is double-capped (≤40% of payable pool and ≤ 60M USD × jackpot count).
- Fees: channels earn 5% (pull payment); platform profit flows into an ERC-4626 sales vault; entropy fees are paid to the randomness provider (like L2 gas) and are non-refundable.

## Contract addresses

<!-- @addresses -->

## Further reading

- Lottery: /docs/lottery
- Scratch Cards: /docs/scratchcard
- Draws & Randomness: /docs/draw-mechanism
- GreatLottoCoin (GLC): /docs/glc
- Lottery Investment: /docs/lottery-position
- Issuing Scratch Cards: /docs/scratchcard-issue
- Sales Channels: /docs/channel
- Contract references: /docs/contract-architecture
