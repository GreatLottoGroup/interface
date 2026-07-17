// Mirrors GreatLottoCore/contracts/libraries/DrawUtils.sol — DO NOT diverge silently.
// The 6+1 prize table, win rate and return rate are FIXED game constants baked into
// DrawUtils._prizeValue (no on-chain getter exposes them). This module re-derives them
// from the same combinatorics so the buy page can display them without a contract call.
//
// Self-check (see __tests__/prizeTiers.test.js): OVERALL_WIN_RATE must round to 22.07%
// and RETURN_RATE (excluding the dynamic jackpot) to 52.69% — the exact figures the
// DrawUtils.sol comment documents. If either drifts, the combinatorics here are wrong.

// --- game constants (DrawUtils.sol L6-13) ---
export const FRONT_NUM = 46;       // 前区号池 1..46
export const FRONT_NUM_C = 6;      // 前区选 6
export const BACK_NUM = 16;        // 后区号池 1..16
export const BACK_NUM_C = 1;       // 后区选 1
export const PRIZE_LEVEL_BASE = 10n ** 18n;
export const TOP_BONUS_FLAG = 888; // 头奖 flag（金额动态，非定额）

/**
 * Mirror of DrawUtils._prizeValue(frontHits, backHit).
 * 原表：[[0,2],[0,2],[1,5],[2,50],[50,500],[1000,5000],[50000,888]]
 * @returns {number} prize multiplier (× PRIZE_LEVEL_BASE), 0 = no prize, 888 = jackpot flag.
 */
export function prizeValue(frontHits, backHit) {
    switch (frontHits) {
        case 0: return backHit === 0 ? 0 : 2;
        case 1: return backHit === 0 ? 0 : 2;
        case 2: return backHit === 0 ? 1 : 5;
        case 3: return backHit === 0 ? 2 : 50;
        case 4: return backHit === 0 ? 50 : 500;
        case 5: return backHit === 0 ? 1000 : 5000;
        case 6: return backHit === 0 ? 50000 : TOP_BONUS_FLAG;
        default: return 0;
    }
}

/**
 * Integer binomial coefficient C(n, k). Iterative form (no factorial intermediates);
 * exact for the ranges here (max C(46,6) = 9,366,819, well within Number precision).
 */
export function comb(n, k) {
    if (k < 0 || k > n) return 0;
    if (k > n - k) k = n - k;
    let r = 1;
    for (let i = 0; i < k; i++) {
        r = (r * (n - i)) / (i + 1);
    }
    return Math.round(r);
}

// Total equally-likely draw outcomes = C(46,6) × 16 = 149,869,104.
export const TOTAL_OUTCOMES = comb(FRONT_NUM, FRONT_NUM_C) * BACK_NUM;

/**
 * @typedef {object} PrizeTier
 * @property {number} frontHits  命中前区个数 0..6
 * @property {0|1} backHit       后区是否命中
 * @property {boolean} isJackpot 头奖档（金额动态）
 * @property {bigint|null} prizeWei  定额奖金（wei），头奖为 null
 * @property {number} outcomes   该档命中的结果数
 * @property {number} probability 单注命中概率 = outcomes / TOTAL_OUTCOMES
 * @property {number} oddsOneIn  约「1 / N」赔率 = round(TOTAL / outcomes)
 * @property {number|null} returnRate 该档返奖率 = prizeValue × probability（头奖动态，为 null）
 */

/** All winning (prize > 0) tiers, sorted by win rate ascending (rarest first). @type {PrizeTier[]} */
export const PRIZE_TIERS = buildTiers();

function buildTiers() {
    const tiers = [];
    for (let f = 0; f <= FRONT_NUM_C; f++) {
        for (let b = 0; b <= 1; b++) {
            const v = prizeValue(f, b);
            if (v === 0) continue;
            const isJackpot = v === TOP_BONUS_FLAG;
            // front-hit combinations: choose f from the 6 drawn × (6-f) from the 40 non-drawn
            const frontComb = comb(FRONT_NUM_C, f) * comb(FRONT_NUM - FRONT_NUM_C, FRONT_NUM_C - f);
            const backComb = b === 1 ? 1 : (BACK_NUM - 1); // 后区命中 1 种 / 未命中 15 种
            const outcomes = frontComb * backComb;
            tiers.push({
                frontHits: f,
                backHit: b,
                isJackpot,
                prizeWei: isJackpot ? null : BigInt(v) * PRIZE_LEVEL_BASE,
                prizeValue: v,
                outcomes,
                probability: outcomes / TOTAL_OUTCOMES,
                oddsOneIn: Math.round(TOTAL_OUTCOMES / outcomes),
                // 该档对返奖率的贡献；头奖金额动态，无固定返奖率。
                returnRate: isJackpot ? null : (v * outcomes) / TOTAL_OUTCOMES,
            });
        }
    }
    // 按中奖率升序：最稀有的头奖（概率最小）自然落在最上，最常见的档在最下。
    // 等额奖档（如 $50 的 4+0 / 3+1）由此按各自命中率细分排序。
    return tiers.sort((a, b) => a.probability - b.probability);
}

// 总中奖率：任一 prize > 0 档的命中概率之和（含头奖档，头奖出现即算中奖）。
export const OVERALL_WIN_RATE =
    PRIZE_TIERS.reduce((s, t) => s + t.outcomes, 0) / TOTAL_OUTCOMES;

// 返奖率：Σ(定额奖金 × 命中数) / 总结果数。不含头奖（头奖金额由奖池动态派发）。
export const RETURN_RATE =
    PRIZE_TIERS.reduce((s, t) => s + (t.isJackpot ? 0 : t.prizeValue * t.outcomes), 0) / TOTAL_OUTCOMES;
