# Draws & Randomness

Every draw on the platform (lottery and scratch cards) uses the **same randomness and settlement mechanism**: randomness from [Pyth Entropy V2](https://docs.pyth.network/entropy) VRF, delivered via an asynchronous two-phase flow that is publicly verifiable, unpredictable, and unmanipulable. This page explains how it works and the fee/security considerations behind it.

## 1. Why Pyth Entropy

The hardest part of an on-chain instant lottery is obtaining a random number that **nobody can predict and nobody can manipulate**. Common approaches fall short:

- Block hash / `block.prevrandao` and similar on-chain data → miners/validators can influence it to some degree.
- Commit-reveal → depends on a counterparty revealing on time; limits both UX and security.

Pyth Entropy V2 is a **VRF (verifiable random function)** service: an off-chain Provider generates a random number with a proof, and the Pyth SDK verifies its origin on-chain. Nobody can predict the outcome or back out once it is known. Base, Arbitrum, Optimism and Unichain share one interface, and the fee is paid in the chain's native gas token (ETH on all).

## 2. The two-phase flow

A draw is not a single transaction that "returns a result immediately" — it happens in two steps:

### Phase 1 · Request (your transaction)

- You submit the draw transaction with an **entropy fee** (`msg.value`) and a 32-byte `userRandomNumber` (your contribution to the entropy).
- After validating inputs, the contract calls `entropy.requestV2{value: fee}` via its base class, records a pending entry, and emits a "requested" event.
- For scratch cards, the request phase **burns the Card and reserves the winning slots up front**, so one card can't be drawn twice.

### Phase 2 · Callback (triggered by the Pyth Provider)

- A few blocks later, the Pyth Provider calls the contract back with the random number (origin already verified by the Pyth SDK).
- The contract derives the result and **settles automatically inside the callback**:
  - Lottery: derive 6 front + 1 back winning numbers, settle by tier, pay the current holder.
  - Scratch cards: for each drawn card, derive a distinct random via `keccak256(random, i)`, decide its tier, and mint a Ticket.
- A "drawn" event is emitted.

> **One request serves many**: scratch cards draw 1–10 at once, and a lottery ticket's multiple groups share one draw — all with a single request and a single fee, deriving multiple results in the callback to amortize cost.

## 3. Moving a stuck draw forward: retry

Once a draw is pending, it cannot be cancelled. If Pyth stays silent past the **timeout** (default 1 hour; admin-adjustable within 60s–24h) or the callback fails, the only way forward is **retry**:

- Call `retryRequest(oldSeq, newUserRandomNumber, deadline)` to **pay a fresh entropy fee** and re-trigger the request.
- A late old request is ignored because its sequence number no longer matches.
- Net state is unchanged: voiding the old request and registering the new one cancel out; a scratch card's burned state is unchanged, and pause/stop does not block an in-flight retry.

## 4. Fees & gas

- The **entropy fee** is priced linearly against the callback gas limit (default 2,500,000; admin-adjustable within 100,000–5,000,000). The default leaves roughly 100% headroom over the worst case and rarely needs changing.
- The entropy fee is **paid to the Pyth Provider and is non-refundable** (like L2 gas); any `msg.value` overpayment is returned to the caller.
- The front end clearly warns that the randomness-service fee is non-refundable before you request a draw.

## 5. Security notes

- `userRandomNumber` is required to be **non-zero** at the contract entry; the front end / SDK must generate 32 bytes with a **cryptographically secure RNG (CSPRNG)** and **must not** use predictable deterministic derivation (e.g. hashing the user's address).
- No extra nonce is added at the contract layer — Pyth's `sequenceNumber` already prevents replay.
- Callback origin is verified by the Pyth SDK; a late duplicate callback is idempotently ignored.
