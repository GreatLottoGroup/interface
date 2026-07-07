// Mirrors contracts/libraries/AwardUtils.sol — DO NOT diverge silently.
// Keep this file aligned 1:1 with on-chain validation: any change here MUST
// have a matching change in AwardUtils.sol (and a test that breaks if either drifts).

// AwardUtils.sol: `uint256 internal constant MAX_AWARD_TIERS = 20;` — must match exactly,
// or the client accepts 21–32 tiers that then revert on-chain (ErrorAwardLengthExceedsLimit).
export const MAX_AWARD_TIERS = 20;

/**
 * @typedef {[bigint, bigint]} AwardEntry  // [prize, count]
 */

/** Coerce raw form values (string / number / bigint) into bigint, throwing on invalid input. */
function toBigInt(v, label) {
    if (typeof v === 'bigint') return v;
    if (v === '' || v === null || v === undefined) {
        throw new Error(`${label}: empty`);
    }
    try {
        return BigInt(v);
    } catch {
        throw new Error(`${label}: not an integer`);
    }
}

/**
 * Normalize an arbitrary input (forms / serialized JSON / mixed types) to canonical
 * AwardEntry[] with bigint members. Drops entries with prize=0 OR count=0 silently
 * (matches contract's expectation that empty-prize tiers are NOT submitted on-chain).
 */
export function normalizeAwards(input) {
    if (!Array.isArray(input)) return [];
    const out = [];
    for (let i = 0; i < input.length; i++) {
        const row = input[i];
        if (!row) continue;
        // accept [prize, count] or { prize, count }
        const rawPrize = Array.isArray(row) ? row[0] : row.prize;
        const rawCount = Array.isArray(row) ? row[1] : row.count;
        if (rawPrize === '' || rawCount === '' || rawPrize == null || rawCount == null) {
            continue;
        }
        const prize = toBigInt(rawPrize, `awards[${i}].prize`);
        const count = toBigInt(rawCount, `awards[${i}].count`);
        if (prize === 0n || count === 0n) continue;
        out.push([prize, count]);
    }
    return out;
}

/**
 * @returns {{ ok: boolean, code?: string, message?: string }}
 *
 * Codes mirror Solidity custom errors:
 *   - ErrorAwardLengthExceedsLimit
 *   - ErrorAwardEntryInvalid
 *   - ErrorAwardCountNotLessThanQuantity
 */
export function validateAwards(awards, quantity) {
    const list = normalizeAwards(awards);
    const q = toBigInt(quantity, 'quantity');

    if (list.length > MAX_AWARD_TIERS) {
        return {
            ok: false,
            code: 'ErrorAwardLengthExceedsLimit',
            message: `awards length ${list.length} exceeds ${MAX_AWARD_TIERS}`,
        };
    }
    let sumCount = 0n;
    for (let i = 0; i < list.length; i++) {
        const [prize, count] = list[i];
        if (prize <= 0n || count <= 0n) {
            return {
                ok: false,
                code: 'ErrorAwardEntryInvalid',
                message: `awards[${i}] must have prize>0 and count>0`,
            };
        }
        sumCount += count;
    }
    if (sumCount >= q) {
        return {
            ok: false,
            code: 'ErrorAwardCountNotLessThanQuantity',
            message: `sum(counts)=${sumCount} must be < quantity=${q}`,
        };
    }
    return { ok: true };
}

/** total bonus = sum(prize_i × count_i). bigint. */
export function getTotalBonus(awards) {
    const list = normalizeAwards(awards);
    let total = 0n;
    for (const [prize, count] of list) total += prize * count;
    return total;
}

/**
 * Compute issuer-facing stats for the form preview. All amounts are bigints (token
 * smallest unit). Probabilities and rates are returned as plain Numbers (lossy ok
 * for display only).
 *
 * @param {AwardEntry[] | object[]} awards
 * @param {bigint|number|string} quantity   total cards to issue
 * @param {bigint|number|string} price      price per card (smallest unit)
 * @param {number} [feeRate=0.10]           channel + sales benefit cut on revenue
 */
export function calcStats(awards, quantity, price, feeRate = 0.10) {
    const list = normalizeAwards(awards);
    const q = toBigInt(quantity, 'quantity');
    const p = toBigInt(price, 'price');

    let winningCount = 0n;
    let totalBonus = 0n;
    const tiers = list.map(([prize, count]) => {
        winningCount += count;
        totalBonus += prize * count;
        const probability = q === 0n ? 0 : Number(count) / Number(q);
        const ev = q === 0n ? 0 : (Number(prize) * Number(count)) / Number(q);
        return { prize, count, probability, ev };
    });

    const emptyCount = q > winningCount ? q - winningCount : 0n;
    const overallWinRate = q === 0n ? 0 : Number(winningCount) / Number(q);
    const totalRevenue = p * q;
    const rtp = totalRevenue === 0n ? 0 : Number(totalBonus) / Number(totalRevenue);
    const grossMargin = 1 - rtp;
    const netMargin = grossMargin - feeRate;
    const upfrontCost = totalBonus;

    return {
        tiers,
        emptyCount,
        winningCount,
        overallWinRate,
        totalBonus,
        totalRevenue,
        rtp,
        grossMargin,
        netMargin,
        upfrontCost,
    };
}
