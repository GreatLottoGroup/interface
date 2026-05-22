import { keccak256, toHex } from 'viem'

/**
 * Card art rendering protocol.
 *
 * Contract `IssueParam.image` field convention (see plan §5.1 STEP 04):
 *   - ""               → derive seed from (name + description + payToken + chainId + tokenId)
 *   - "v1:<seedHex>"   → use the explicit hex seed (8 bytes)
 *
 * MVP only emits "" on issue; this module supports parsing both for forward compatibility.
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

/** Linear congruential generator from a 256-bit seed — pure, deterministic. */
function* lcgStream(seed) {
    let x = seed & ((1n << 64n) - 1n);
    if (x === 0n) x = 1n;
    while (true) {
        // Numerical Recipes / glibc-ish constants in 64-bit
        x = (x * 6364136223846793005n + 1442695040888963407n) & ((1n << 64n) - 1n);
        yield x;
    }
}

/**
 * Build a deterministic palette from seed. Returns CSS color strings.
 * The first color is the dominant background, subsequent are accents.
 */
export function paletteFromSeed(seed) {
    const gen = lcgStream(seed);
    const next = () => Number(gen.next().value & 0xffffffffn);
    const hue = (offset = 0) => (next() % 360) + offset;
    const baseHue = hue();
    const accentHue = (baseHue + 25 + (next() % 90)) % 360;
    const goldHue = 40 + (next() % 12);
    return {
        bg: `hsl(${baseHue} 60% 12%)`,
        bgEdge: `hsl(${baseHue} 70% 8%)`,
        accent: `hsl(${accentHue} 80% 60%)`,
        accentSoft: `hsl(${accentHue} 60% 35%)`,
        gold: `hsl(${goldHue} 85% 56%)`,
        goldSoft: `hsl(${goldHue} 50% 40%)`,
    };
}

/**
 * Pick decorative motifs deterministically. Returns an array of motif keys; the
 * SVG renderer can switch on these keys.
 */
export function motifsFromSeed(seed) {
    const dictionary = ['coins', 'sparkle', 'ribbon', 'symbol', 'lucky', 'trophy', 'foil'];
    const gen = lcgStream(seed ^ 0xa5a5a5a5n);
    const idx1 = Number(gen.next().value % BigInt(dictionary.length));
    let idx2;
    do {
        idx2 = Number(gen.next().value % BigInt(dictionary.length));
    } while (idx2 === idx1);
    return [dictionary[idx1], dictionary[idx2]];
}

/**
 * Compose all card-art parameters from a Card object. UI components consume this
 * directly; SVG rendering layered on top is intentionally NOT in this file
 * (separation: pure derivation here, JSX in a CardArtwork component).
 */
export function composeCardArt(card, chainId) {
    const { seed, source } = resolveCardSeed(card, chainId);
    return {
        seed,
        source,
        palette: paletteFromSeed(seed),
        motifs: motifsFromSeed(seed),
        version: CARD_ART_VERSION,
    };
}
