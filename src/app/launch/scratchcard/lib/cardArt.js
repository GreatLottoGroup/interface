import { keccak256, toHex } from 'viem'

/**
 * Card art rendering protocol.
 *
 * Contract `IssueParam.image` field convention (see plan §5.1 STEP 04):
 *   - ""               → derive seed from (name + description + payToken + chainId + tokenId)
 *   - "v1:<seedHex>"   → use the explicit hex seed (8 bytes — see "v1 entropy"
 *                        note below; only 64 bits get encoded by the protocol)
 *
 * MVP only emits "" on issue; this module supports parsing both for forward compatibility.
 *
 * v1 entropy: derived seeds are full 256-bit keccak outputs; explicit seeds
 * are 64-bit by protocol. We fold all 256 bits into a 64-bit value, then run
 * splitmix64 with a per-lane key to get 4 ~independent 64-bit streams (theme
 * / motif / pattern / palette jitter). For derived seeds, two cards collide
 * across all 4 dimensions only if every lane's mix64 output coincides — an
 * effective 4×64 = 256-bit collision space (matching the keccak input). For
 * explicit seeds, 64-bit space is the protocol limit.
 */

export const CARD_ART_VERSION = 'v1';

/** keccak256(utf8(parts.join('|'))) — deterministic seed from card metadata. */
export function deriveSeedFromCard({ name = '', description = '', payToken = '', chainId = 0, tokenId = 0n } = {}) {
    const ingredient = [
        String(name),
        String(description),
        String(payToken).toLowerCase(),
        String(chainId),
        String(tokenId),
    ].join('|');
    const bytes = new TextEncoder().encode(ingredient);
    return BigInt(keccak256(toHex(bytes)));
}

/**
 * Parse `Card.image` field per the protocol.
 *
 * @returns {{ seed: bigint, source: 'derived' | 'explicit' }}
 */
export function resolveCardSeed(card, chainId) {
    const image = (card?.image ?? '').trim();
    if (image.startsWith(`${CARD_ART_VERSION}:`)) {
        const hex = image.slice(CARD_ART_VERSION.length + 1);
        if (/^0x?[0-9a-fA-F]+$/.test(hex)) {
            const cleaned = hex.startsWith('0x') ? hex : `0x${hex}`;
            return { seed: BigInt(cleaned), source: 'explicit' };
        }
    }
    return {
        seed: deriveSeedFromCard({
            name: card?.name,
            description: card?.description,
            payToken: card?.payToken ?? card?.payCoin ?? '',
            chainId,
            tokenId: card?.tokenId ?? 0n,
        }),
        source: 'derived',
    };
}

const MASK64 = (1n << 64n) - 1n;

/**
 * splitmix64 finalizer (Sebastiano Vigna). Strong avalanche even on small
 * inputs — flipping any single input bit perturbs ~half the output bits.
 */
function mix64(x) {
    let z = (x + 0x9e3779b97f4a7c15n) & MASK64;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK64;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK64;
    z = (z ^ (z >> 31n)) & MASK64;
    return z;
}

/**
 * Derive a 64-bit lane seed: fold all 256 bits of `seed` into a single
 * 64-bit value (XOR across the four 64-bit chunks), then mix with a
 * lane-specific salt. For derived 256-bit seeds this uses full entropy;
 * for explicit 64-bit seeds the high chunks are zero and only the low
 * chunk + lane salt matter.
 */
function laneSeed(seed, laneIdx) {
    const low  = seed & MASK64;
    const mid1 = (seed >> 64n) & MASK64;
    const mid2 = (seed >> 128n) & MASK64;
    const high = (seed >> 192n) & MASK64;
    const folded = low ^ mid1 ^ mid2 ^ high;
    const laneSalt = BigInt(laneIdx) * 0x9e3779b97f4a7c15n & MASK64;
    return mix64(folded ^ laneSalt);
}

const LANE_THEME   = 0;
const LANE_MOTIF   = 1;
const LANE_PATTERN = 2;
const LANE_PALETTE = 3;

/** Linear congruential generator from a 64-bit lane seed. Pure, deterministic. */
function* lcgStream(seed64) {
    let x = seed64 & MASK64;
    if (x === 0n) x = 1n;
    while (true) {
        // Numerical Recipes / glibc-ish constants in 64-bit
        x = (x * 6364136223846793005n + 1442695040888963407n) & MASK64;
        yield x;
    }
}

/**
 * Named palette themes. Each theme defines a base hue + saturation/lightness
 * envelope; `paletteFromSeed` picks one and adds ±8° intra-theme hue jitter.
 */
export const PALETTE_THEMES = [
    { name: 'midnight', baseHue: 230, satBg: 55, lightBg: 12, goldHue: 48 },
    { name: 'jewel',    baseHue: 285, satBg: 60, lightBg: 14, goldHue: 38 },
    { name: 'emerald',  baseHue: 155, satBg: 55, lightBg: 12, goldHue: 45 },
    { name: 'sunset',   baseHue: 18,  satBg: 65, lightBg: 14, goldHue: 35 },
    { name: 'rose',     baseHue: 340, satBg: 55, lightBg: 13, goldHue: 42 },
    { name: 'royal',    baseHue: 260, satBg: 60, lightBg: 11, goldHue: 48 },
    { name: 'forest',   baseHue: 130, satBg: 50, lightBg: 10, goldHue: 40 },
    { name: 'arctic',   baseHue: 200, satBg: 45, lightBg: 14, goldHue: 50 },
];

/**
 * Pick a theme deterministically. Uses lane 0 of the 4-lane split so adding
 * themes / motifs / patterns to other dimensions never affects theme picks.
 *
 * NOTE — within-dimension stability: appending a new theme to PALETTE_THEMES
 * changes BigInt(PALETTE_THEMES.length), which shifts the modulo result for
 * every seed in this dimension. So while cross-dimension independence holds,
 * an *intra-dimension* dictionary expansion is a v2 event for already-issued
 * cards. Keep dictionary lengths fixed once mainnet ships, or bump
 * CARD_ART_VERSION and render legacy cards with the v1 dictionary.
 */
export function themeFromSeed(seed) {
    const gen = lcgStream(laneSeed(seed, LANE_THEME));
    const idx = Number(gen.next().value % BigInt(PALETTE_THEMES.length));
    return PALETTE_THEMES[idx];
}

/**
 * Build a deterministic palette from `seed` and a (possibly pre-computed)
 * `theme`. If `theme` is omitted we resolve it ourselves; passing it lets
 * callers avoid running themeFromSeed twice per render (m9 fix).
 */
export function paletteFromSeed(seed, theme = themeFromSeed(seed)) {
    const gen = lcgStream(laneSeed(seed, LANE_PALETTE));
    const next = () => Number(gen.next().value & 0xffffffffn);
    const jitter = (next() % 17) - 8;
    const bgHue = (theme.baseHue + jitter + 360) % 360;
    const accentHue = (bgHue + 25 + (next() % 90)) % 360;
    const goldHue = theme.goldHue + (next() % 12);
    return {
        bg:         `hsl(${bgHue} ${theme.satBg}% ${theme.lightBg}%)`,
        bgEdge:     `hsl(${bgHue} ${Math.min(theme.satBg + 12, 90)}% ${Math.max(theme.lightBg - 4, 4)}%)`,
        accent:     `hsl(${accentHue} 80% 60%)`,
        accentSoft: `hsl(${accentHue} 60% 35%)`,
        gold:       `hsl(${goldHue} 85% 56%)`,
        goldSoft:   `hsl(${goldHue} 50% 40%)`,
    };
}

/** Decorative motif keys. Renderer in CardArtwork switches on these. */
export const MOTIF_DICTIONARY = [
    'coins', 'sparkle', 'ribbon', 'symbol', 'lucky', 'trophy', 'foil',
    'clover', 'horseshoe', 'diamond', 'crown', 'gem',
];

/** Pick 2 distinct motifs from lane 1. */
export function motifsFromSeed(seed) {
    const gen = lcgStream(laneSeed(seed, LANE_MOTIF));
    const idx1 = Number(gen.next().value % BigInt(MOTIF_DICTIONARY.length));
    let idx2;
    do {
        idx2 = Number(gen.next().value % BigInt(MOTIF_DICTIONARY.length));
    } while (idx2 === idx1);
    return [MOTIF_DICTIONARY[idx1], MOTIF_DICTIONARY[idx2]];
}

/** Background pattern variants. CardArtwork chooses an SVG <pattern> by name. */
export const BG_PATTERNS = ['grid', 'dots', 'chevron', 'rays'];

export function patternFromSeed(seed) {
    const gen = lcgStream(laneSeed(seed, LANE_PATTERN));
    const idx = Number(gen.next().value % BigInt(BG_PATTERNS.length));
    return BG_PATTERNS[idx];
}

/**
 * Compose all card-art parameters from a Card object. UI components consume this
 * directly; SVG rendering layered on top is intentionally NOT in this file
 * (separation: pure derivation here, JSX in a CardArtwork component).
 */
export function composeCardArt(card, chainId) {
    const { seed, source } = resolveCardSeed(card, chainId);
    // m9: resolve theme once, share between palette and `theme` field.
    const theme = themeFromSeed(seed);
    return {
        seed,
        source,
        palette: paletteFromSeed(seed, theme),
        motifs: motifsFromSeed(seed),
        theme: theme.name,
        pattern: patternFromSeed(seed),
        version: CARD_ART_VERSION,
    };
}
