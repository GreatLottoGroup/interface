/**
 * Pure helpers for deriving display-time card statistics from on-chain reads.
 *
 * On-chain accounting (see ScratchCard.sol):
 *   - `_remainingCards[tokenId]` is initialized to `quantity` and ONLY decremented
 *     at draw-request time (burnCardForDraw path), restored on timeout / failure.
 *     It is NOT touched by buy / mintCard.
 *   - ERC6909 `totalSupply(tokenId)` (`Card.totalSupply` field) tracks held-but-
 *     not-yet-burned cards: incremented on mintCard, decremented on burnCardForDraw.
 *
 * Therefore:
 *   - Bought-and-still-held: `sold = card.totalSupply`
 *   - Total draw requests filed (in-flight + completed): `quantity - remainingCards`
 *   - Currently in-flight: `pendingCount`
 *   - Completed draws: `(quantity - remainingCards) - pendingCount`
 *   - Buyable (hard cap from contract `mintCard`): `quantity - sold`
 */

/**
 * @param {{ quantity: bigint, totalSupply: bigint }} card
 * @param {{ remainingCards: bigint, pendingCount: bigint }} overview
 */
export function deriveCardStats(card, overview) {
    const quantity = BigInt(card?.quantity ?? 0n);
    const sold = BigInt(card?.totalSupply ?? 0n);
    const remainingCards = BigInt(overview?.remainingCards ?? 0n);
    const pending = BigInt(overview?.pendingCount ?? 0n);

    const totalRequested = quantity > remainingCards ? quantity - remainingCards : 0n;
    const drawn = totalRequested > pending ? totalRequested - pending : 0n;
    const buyable = quantity > sold ? quantity - sold : 0n;

    return {
        quantity,
        sold,
        remainingCards,
        pending,
        drawn,
        buyable,
    };
}
