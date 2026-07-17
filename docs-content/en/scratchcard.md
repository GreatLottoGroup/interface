# Scratch Cards

Scratch Cards is a decentralized "instant lottery" platform. Anyone can issue their own scratch card, and anyone can buy one and scratch it open instantly. The randomness comes from Pyth Entropy V2: unpredictable and unmanipulable.

This page is for buyers: **how to buy** and **how to draw**. To issue your own card, see [Issuing Scratch Cards](/docs/scratchcard-issue).

## 1. What a scratch card is

Each card is issued by a creator with a custom face, price, total supply, and **prize structure**. The model mirrors real-world printed scratch cards — "a print run with a fixed number of prizes hidden among a fixed number of cards":

- Prizes are a **fixed count hidden in a fixed number of cards**; scratching one leaves one fewer (sampling without replacement).
- Each card's prize pool is **pre-funded in full by the creator at issue time** — whether a buyer can be paid **does not depend on later sales**, which structurally removes any "pool drained by latecomers" risk.

Buying gives you that many **Card tokens** (ERC6909 NFT), representing ownership and the right to draw.

## 2. How to buy

- Call `buyScratchCard` to buy N cards; or use `buyAndDraw` to **buy + draw immediately in one transaction**.
- Total cost = `unit price × quantity`.
- An EIP-2612 permit variant is supported (authorize + buy in one transaction) — no separate approve needed.
- Paused / stopped cards cannot be bought.
- Currencies are **USDC** and **GLC** (see [GLC](/docs/glc)).

> The approve / permit spender is the standalone **PrizePool contract** address, not the scratch-card main contract. The front end handles this automatically; this note is so you can verify the transaction.

## 3. How to draw

A draw is **asynchronous and two-phase**, and you may draw **1–10 cards** at once:

1. **Request**: call `draw(tokenId, quantity, userRandomNumber, deadline)` (for cards you already hold) or `buyAndDraw`, with an entropy fee. The request phase **burns the Card and reserves the prize slots first**, preventing double-spend.
2. **Callback**: the Pyth Provider calls back a few blocks later with the random number.
3. **Auto-draw**: the contract derives an independent random number for each card, decides its tier, and mints a **Ticket** for each; winnings are paid from that card's pool automatically.

> One request serves 1–10 cards: a single entropy fee and one randomness request; the callback derives distinct randoms per card to amortize cost.

### Tickets

Every drawn card mints a **Ticket** (ERC6909) recording its actual prize amount (**including 0 = no prize**). Tickets are freely transferable, and remain viewable even if the source card is later stopped.

## 4. How winning is decided

Scratch cards use **no fixed odds table** — they emulate real scratch cards' sampling without replacement:

- The instant chance of hitting a tier = **that tier's remaining count ÷ remaining total cards** (it shifts as cards are scratched).
- Two key properties:
  1. **Equal expectation**: no matter which buyer you are or in what order cards are scratched, every card has the same expected prize across the whole print run (= total prize ÷ total supply). Early vs late makes no difference.
  2. **Exact pool zeroing**: once a card is fully drawn, each tier is exhausted exactly, and total payout equals the creator's pre-funded total — no over-issuance, no "prize that never came out."

## 5. Payout & claiming

- Winnings are paid from **that card's own pool**.
- The draw callback uses **soft-payment fallback**: if a transfer fails (e.g. a contract that rejects funds), the amount moves to a "pending payout" you claim later via `claimPayout()` — **the draw callback never reverts on payout failure**.
- `claimPayout()` and the `pendingPayoutOf(yourAddress)` view live on the standalone **PrizePool contract**.

## 6. Things to know

- **A draw, once pending, is irreversible**: the Card is burned and slots reserved; the only way forward is retry.
- **Timeout / callback failure** → call `retryRequest` to pay a fresh entropy fee and re-trigger; the old request is voided and the Card's burned state is unchanged.
- **No refunds**: card price and reserved prize are never refunded; the entropy fee goes to the randomness service and is non-refundable (overpayment is returned). Each retry pays the entropy fee again.
