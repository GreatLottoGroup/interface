'use client';

import { useId, useMemo } from 'react';
import { useChainId } from 'wagmi';
import { useTranslations } from 'next-intl';

import { composeCardArt } from '@/launch/scratchcard/lib/cardArt';
import { cn } from '@/lib/cn';

/**
 * Deterministic SVG card artwork.
 *
 * Renders from `Card` metadata (or in-progress draft) — never from any external
 * image source. M4 visual language: themed gradient background, swappable
 * background pattern (grid / dots / chevron / rays), guilloché concentric
 * arcs, foil sheen, two motif badges (12-motif dictionary), scratch panel.
 *
 * @param {object} props
 * @param {{ name?: string, description?: string, image?: string, payToken?: string, tokenId?: bigint, price?: bigint, quantity?: bigint, awards?: Array<[bigint, bigint]> }} props.card
 * @param {string} [props.coinName]
 * @param {(amt: bigint) => string} [props.formatAmount]
 * @param {string} [props.className]
 */
export default function CardArtwork({ card, coinName, formatAmount = (v) => v?.toString?.() ?? '', className }) {
    const chainId = useChainId();
    const t = useTranslations('ScratchCard.cardArt');
    const art = useMemo(() => composeCardArt(card ?? {}, chainId), [card, chainId]);
    const { palette, motifs, seed, pattern } = art;

    const topPrize = useMemo(() => {
        if (!card?.awards || card.awards.length === 0) return null;
        let max = 0n;
        for (const row of card.awards) {
            const p = Array.isArray(row) ? BigInt(row[0]) : BigInt(row.prize ?? 0);
            if (p > max) max = p;
        }
        return max;
    }, [card]);

    // C1 fix: useId() gives a guaranteed-unique SVG <defs> id per component
    // instance. Previously we used a 16-bit seed suffix → collisions on
    // explore-page lists with many cards caused gradient cross-talk.
    // useId returns ":r0:" style strings; sanitize colons (invalid in SVG ids).
    const reactId = useId();
    const id = `card-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const name = card?.name?.trim() || t('untitled');
    const patternRotation = Number(seed % 90n);

    return (
        <div className={cn('relative w-full max-w-md aspect-[5/3]', className)}>
            <svg
                viewBox="0 0 500 300"
                xmlns="http://www.w3.org/2000/svg"
                className="absolute inset-0 w-full h-full rounded-lg shadow-lg"
                role="img"
                aria-label={t('ariaLabel', { name })}
            >
                <defs>
                    <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor={palette.bg} />
                        <stop offset="100%" stopColor={palette.bgEdge} />
                    </linearGradient>
                    <radialGradient id={`${id}-foil`} cx="0.7" cy="0.3" r="0.8">
                        <stop offset="0%" stopColor={palette.gold} stopOpacity="0.45" />
                        <stop offset="60%" stopColor={palette.accent} stopOpacity="0.15" />
                        <stop offset="100%" stopColor="transparent" />
                    </radialGradient>
                    {renderBgPatternDef(pattern, id, palette, patternRotation)}
                </defs>

                {/* base */}
                <rect width="500" height="300" rx="14" fill={`url(#${id}-bg)`} />
                <rect width="500" height="300" rx="14" fill={`url(#${id}-pattern)`} />

                {/* guilloché — 3 concentric arcs at seed-driven offset.
                   Mask to 16 bits BEFORE Number() to avoid losing precision on
                   the 256-bit seed (Number can't represent ints > 2^53). */}
                {[0, 1, 2].map((i) => {
                    const rad = 90 + i * 38;
                    const cx = 60 + Number((seed >> BigInt(8 + i * 4)) & 0xFFFFn) % 380;
                    const cy = 30 + Number((seed >> BigInt(12 + i * 3)) & 0xFFFFn) % 240;
                    return (
                        <circle
                            key={i}
                            cx={cx}
                            cy={cy}
                            r={rad}
                            fill="none"
                            stroke={palette.gold}
                            strokeOpacity="0.12"
                            strokeWidth="0.7"
                        />
                    );
                })}

                {/* foil sheen */}
                <rect width="500" height="300" rx="14" fill={`url(#${id}-foil)`} />

                {/* motif badges (top-left + top-right) */}
                <g transform="translate(28, 32)">{renderMotif(motifs[0], palette, 28)}</g>
                <g transform="translate(444, 32)">{renderMotif(motifs[1], palette, 28)}</g>

                {/* card name */}
                <text x="250" y="78" textAnchor="middle" fill={palette.gold} fontFamily="ui-sans-serif, system-ui" fontWeight="700" fontSize="28" letterSpacing="2">
                    {truncate(name.toUpperCase(), 24)}
                </text>

                {/* coin / price strip */}
                {coinName && (
                    <text x="250" y="104" textAnchor="middle" fill={palette.accent} fontFamily="ui-monospace, monospace" fontSize="11" letterSpacing="3">
                        {coinName.toUpperCase()}
                    </text>
                )}

                {/* scratch panel */}
                <g transform="translate(60, 138)">
                    <rect
                        x="0"
                        y="0"
                        width="380"
                        height="118"
                        rx="8"
                        fill={palette.accentSoft}
                        fillOpacity="0.55"
                        stroke={palette.gold}
                        strokeOpacity="0.4"
                        strokeWidth="1"
                        strokeDasharray="3 4"
                    />
                    <text x="190" y="64" textAnchor="middle" fill={palette.gold} fontFamily="ui-sans-serif, system-ui" fontWeight="600" fontSize="13" letterSpacing="6">
                        {t('scratchHere')}
                    </text>
                    <text x="190" y="86" textAnchor="middle" fill={palette.gold} fontOpacity="0.6" fontFamily="ui-monospace, monospace" fontSize="9" letterSpacing="3">
                        ★    ★    ★
                    </text>
                </g>

                {/* footer: top prize + tokenId */}
                {topPrize != null && topPrize > 0n && (
                    <text x="28" y="280" fill={palette.accent} fontFamily="ui-monospace, monospace" fontSize="11">
                        {t('topPrize')} · {formatAmount(topPrize)} {coinName || ''}
                    </text>
                )}
                {card?.tokenId != null && (
                    <text x="472" y="280" textAnchor="end" fill={palette.accent} fontFamily="ui-monospace, monospace" fontSize="11" fillOpacity="0.7">
                        #{card.tokenId.toString()}
                    </text>
                )}
            </svg>
        </div>
    );
}

function truncate(s, max) {
    if (s.length <= max) return s;
    return s.slice(0, max - 1) + '…';
}

/**
 * Background pattern <pattern> def. ID is `${idBase}-pattern` regardless of
 * variant so the consumer fill can reference one stable URL.
 */
function renderBgPatternDef(kind, idBase, p, rotation) {
    const patternId = `${idBase}-pattern`;
    switch (kind) {
        case 'dots':
            return (
                <pattern id={patternId} width="14" height="14" patternUnits="userSpaceOnUse" patternTransform={`rotate(${rotation})`}>
                    <circle cx="3" cy="3" r="1.1" fill={p.accentSoft} fillOpacity="0.32" />
                </pattern>
            );
        case 'chevron':
            return (
                <pattern id={patternId} width="20" height="20" patternUnits="userSpaceOnUse" patternTransform={`rotate(${rotation})`}>
                    <path d="M 0 14 L 10 4 L 20 14" fill="none" stroke={p.accentSoft} strokeOpacity="0.24" strokeWidth="0.8" />
                </pattern>
            );
        case 'rays':
            return (
                <pattern id={patternId} width="28" height="28" patternUnits="userSpaceOnUse" patternTransform={`rotate(${rotation})`}>
                    <path d="M 14 0 L 14 28" stroke={p.accentSoft} strokeOpacity="0.18" strokeWidth="0.6" />
                    <path d="M 0 14 L 28 14" stroke={p.accentSoft} strokeOpacity="0.18" strokeWidth="0.6" />
                    <circle cx="14" cy="14" r="1.4" fill={p.gold} fillOpacity="0.25" />
                </pattern>
            );
        case 'grid':
        default:
            return (
                <pattern id={patternId} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform={`rotate(${rotation})`}>
                    <path d="M 8 0 L 0 0 0 8" fill="none" stroke={p.accentSoft} strokeOpacity="0.25" strokeWidth="0.5" />
                </pattern>
            );
    }
}

function renderMotif(key, p, size) {
    const s = size;
    switch (key) {
        case 'coins':
            return (
                <g>
                    <circle cx={0} cy={0} r={s / 2} fill={p.gold} fillOpacity="0.85" stroke={p.goldSoft} />
                    <circle cx={s / 4} cy={s / 4} r={s / 2.4} fill={p.gold} fillOpacity="0.7" stroke={p.goldSoft} />
                    <text x={s / 4} y={s / 4 + 4} textAnchor="middle" fill={p.bg} fontSize={s / 2} fontWeight="700">$</text>
                </g>
            );
        case 'sparkle':
            return (
                <g fill={p.gold}>
                    <path d={`M 0 -${s/2} L ${s/8} -${s/8} L ${s/2} 0 L ${s/8} ${s/8} L 0 ${s/2} L -${s/8} ${s/8} L -${s/2} 0 L -${s/8} -${s/8} Z`} opacity="0.85" />
                </g>
            );
        case 'ribbon':
            return (
                <g>
                    <path d={`M -${s/2} -${s/4} L ${s/2} -${s/4} L ${s/3} 0 L ${s/2} ${s/4} L -${s/2} ${s/4} L -${s/3} 0 Z`} fill={p.accent} stroke={p.accentSoft} />
                </g>
            );
        case 'symbol':
            return (
                <g>
                    <circle cx={0} cy={0} r={s/2} fill="none" stroke={p.gold} strokeWidth={2} />
                    <text x={0} y={s/4} textAnchor="middle" fill={p.gold} fontSize={s * 0.6} fontWeight="700">$</text>
                </g>
            );
        case 'lucky':
            return (
                <g fill={p.gold}>
                    <path d={`M 0 ${s/4} C -${s/2} 0 -${s/2} -${s/2} 0 -${s/4} C ${s/2} -${s/2} ${s/2} 0 0 ${s/4} Z`} opacity="0.85" />
                </g>
            );
        case 'trophy':
            return (
                <g fill={p.gold} stroke={p.goldSoft}>
                    <rect x={-s/3} y={-s/3} width={s*2/3} height={s/2} rx={2} />
                    <rect x={-s/8} y={s/6} width={s/4} height={s/4} />
                </g>
            );
        case 'clover': {
            // 4-leaf clover: four ellipses arranged around origin
            const r = s / 2.6;
            return (
                <g fill={p.gold}>
                    <ellipse cx={0} cy={-r} rx={r * 0.7} ry={r} opacity="0.85" />
                    <ellipse cx={0} cy={r} rx={r * 0.7} ry={r} opacity="0.85" />
                    <ellipse cx={-r} cy={0} rx={r} ry={r * 0.7} opacity="0.85" />
                    <ellipse cx={r} cy={0} rx={r} ry={r * 0.7} opacity="0.85" />
                    <circle cx={0} cy={0} r={r * 0.35} fill={p.goldSoft} />
                </g>
            );
        }
        case 'horseshoe': {
            // U-shape stroke + dots at the tips
            const r = s / 2;
            return (
                <g fill="none" stroke={p.gold} strokeWidth={s * 0.18} strokeLinecap="round">
                    <path d={`M -${r * 0.7} -${r * 0.4} A ${r} ${r} 0 1 0 ${r * 0.7} -${r * 0.4}`} />
                    <circle cx={-r * 0.7} cy={-r * 0.4} r={s * 0.06} fill={p.gold} stroke="none" />
                    <circle cx={r * 0.7} cy={-r * 0.4} r={s * 0.06} fill={p.gold} stroke="none" />
                </g>
            );
        }
        case 'diamond': {
            const r = s / 2;
            return (
                <g>
                    <path d={`M 0 -${r} L ${r * 0.6} 0 L 0 ${r} L -${r * 0.6} 0 Z`} fill={p.gold} stroke={p.goldSoft} />
                    <path d={`M 0 -${r} L ${r * 0.25} -${r * 0.4} L 0 0 L -${r * 0.25} -${r * 0.4} Z`} fill={p.accent} fillOpacity="0.6" />
                </g>
            );
        }
        case 'crown': {
            const r = s / 2;
            return (
                <g fill={p.gold} stroke={p.goldSoft}>
                    <path d={`M -${r} ${r * 0.2} L -${r} -${r * 0.4} L -${r * 0.5} 0 L 0 -${r} L ${r * 0.5} 0 L ${r} -${r * 0.4} L ${r} ${r * 0.2} Z`} />
                    <rect x={-r} y={r * 0.2} width={r * 2} height={r * 0.35} fill={p.goldSoft} />
                    <circle cx={0} cy={-r * 0.7} r={s * 0.07} fill={p.accent} />
                </g>
            );
        }
        case 'gem': {
            // Faceted hexagon
            const r = s / 2;
            const top = -r * 0.85;
            const mid = -r * 0.3;
            const bot = r;
            return (
                <g stroke={p.goldSoft} strokeWidth={0.8}>
                    <path d={`M -${r * 0.6} ${top} L ${r * 0.6} ${top} L ${r} ${mid} L 0 ${bot} L -${r} ${mid} Z`} fill={p.gold} fillOpacity="0.9" />
                    <path d={`M -${r * 0.6} ${top} L 0 ${mid} L ${r * 0.6} ${top}`} fill={p.accent} fillOpacity="0.55" />
                    <path d={`M -${r} ${mid} L 0 ${mid} L 0 ${bot}`} fill="none" stroke={p.gold} strokeOpacity="0.5" />
                </g>
            );
        }
        case 'foil':
        default:
            return (
                <g>
                    <circle cx={0} cy={0} r={s/2} fill={p.gold} fillOpacity="0.9" />
                    <circle cx={0} cy={0} r={s/3} fill={p.accent} fillOpacity="0.85" />
                </g>
            );
    }
}
