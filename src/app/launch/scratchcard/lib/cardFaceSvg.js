// Client-side ScratchCard NFT face SVG generator — for the issue-form live preview only.
//
// ⚠️ SOURCE OF TRUTH = ScratchCard/contracts/libraries/ColorPalette.sol + NFTSVG.sol
//    (visually mirrored by ScratchCard/doc/scratchcard-nft-face-gold.html, from which the
//    palette + layout below are ported near-verbatim).
//
// This is an APPROXIMATE preview so the issuer can see the color effect of a chosen hue
// BEFORE the card exists on-chain (no tokenId → cannot call tokenURI). The authoritative
// artwork is always the on-chain tokenURI SVG after issuance. If the contract palette or
// SVG layout changes, this file MUST be updated to match (there is no automatic sync).

const SANS = "'Helvetica Neue', Arial, sans-serif";

// ── palette factory: the ONLY input is a hue ∈ [0,360); a pure function derives the whole
//    palette via fixed S/L per role (mirrors ColorPalette.deriveFromHue). ──
export function hsl(h, s, l) {
    return `hsl(${((h % 360) + 360) % 360} ${s}% ${l}%)`;
}

export function deriveFromHue(hue) {
    const grad = [hsl(hue, 85, 84), hsl(hue, 65, 52), hsl(hue, 70, 39), hsl(hue, 86, 72)];
    const hi = hsl(hue, 86, 72), main = hsl(hue, 65, 52), deepEnd = hsl(hue, 70, 39);
    return {
        hue, grad, hi, main, deepEnd,
        bg: [hsl(hue, 34, 13), hsl(hue, 28, 8), hsl(hue, 24, 4)],
        val: hsl(hue, 50, 77),
        valBright: hsl(hue, 55, 80),
        odds: hsl(hue, 40, 66),
        label: hsl(hue, 30, 56),
        labelDim: hsl(hue, 26, 48),
        footLabel: hsl(hue, 24, 44),
        dot: hsl(hue, 55, 36),
        scratch: hsl(hue, 28, 14),
        stampLine: hsl(hue, 86, 72),
        stampText: hsl(hue, 88, 84),
        hitTint: main,
    };
}

// Dirty bands (mustard ~42–72°, dead-grass green ~95–140°). Only relevant to the auto-derive
// (hue=0) path; the issue form always passes an explicit non-zero hue and skips this. Kept for
// parity with the contract's resolveHue so an auto preview would match if ever needed.
const DIRTY = [[42, 72], [95, 140]];
const DIRTY_SPAN = DIRTY.reduce((a, [s, e]) => a + (e - s), 0);
export function cleanHue(t) {
    let h = t;
    for (const [s, e] of DIRTY) { if (h >= s) h += (e - s); else break; }
    return h % 360;
}
export function seedOf(tokenId, name) {
    let h = 2166136261 >>> 0;
    const s = String(tokenId) + '|' + name;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
}
function genPalette(seed) { return deriveFromHue(cleanHue(seed % (360 - DIRTY_SPAN))); }
function paletteOf(tokenId, name) { return genPalette(seedOf(tokenId, name)); }

// ── percentage formatters (mirror ColorPalette.fmtPct2 / fmtPctDyn) ──
export function fmtPct2(num, den) {
    if (!den) return '—';
    const bp = Math.round((num / den) * 10000);
    return Math.floor(bp / 100) + '.' + String(bp % 100).padStart(2, '0') + '%';
}
export function fmtPctDyn(num, den) {
    if (!den) return '—';
    let s = ((num / den) * 100).toFixed(7);
    s = s.replace(/\.?0+$/, '');
    return s + '%';
}
function fmtOdds(cnt, quantity) { return fmtPctDyn(cnt, quantity); }
function fmtWinRate(awards, quantity) {
    return fmtPct2(awards.reduce((a, [, cnt]) => a + cnt, 0), quantity);
}
function fmtRTP(awards, price, quantity) {
    const p = Number(price);
    return fmtPct2(awards.reduce((a, [amt, cnt]) => a + amt * cnt, 0), p * quantity);
}

// XML-escape user-controlled text before splicing into SVG markup (mirrors NFTMeta escaping).
// The preview renders inside an <img> data URI so scripts can't execute, but unescaped
// '&' / '<' would produce invalid XML and break rendering.
function escapeXml(s) {
    return String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

// background diagonal texture (fixed, low-opacity main color); height auto-fits the card
function bgPattern(H, c) {
    let g = '';
    for (let i = -5; i < 18; i++) g += `<line x1="${i * 38}" y1="0" x2="${i * 38 + 260}" y2="${H}" stroke="${c.main}" stroke-width="5"/>`;
    return `<g opacity=".045">${g}</g>`;
}

function defs(p, glow, c) {
    return `
    <linearGradient id="${p}gold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${c.grad[0]}"/><stop offset=".4" stop-color="${c.grad[1]}"/>
      <stop offset=".7" stop-color="${c.grad[2]}"/><stop offset="1" stop-color="${c.grad[3]}"/>
    </linearGradient>
    <linearGradient id="${p}goldH" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${c.deepEnd}" stop-opacity="0"/><stop offset=".5" stop-color="${c.hi}"/>
      <stop offset="1" stop-color="${c.deepEnd}" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="${p}bg" cx="50%" cy="0%" r="110%">
      <stop offset="0" stop-color="${c.bg[0]}"/><stop offset=".5" stop-color="${c.bg[1]}"/>
      <stop offset="1" stop-color="${c.bg[2]}"/>
    </radialGradient>
    ${glow ? `<filter id="${p}glow" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="2.6" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <radialGradient id="${p}halo" cx="50%" cy="32%" r="75%">
      <stop offset="0" stop-color="${c.main}" stop-opacity=".34"/>
      <stop offset="1" stop-color="${c.main}" stop-opacity="0"/></radialGradient>` : ''}`;
}

const TIER_ROW_H = 24;
const PRIZE_X = 78;
const ODDS_X = 212;
function tierRows(p, awards, top, quantity, hitAmt, c) {
    let svg = '';
    awards.forEach(([amt, cnt], i) => {
        const y = top + i * TIER_ROW_H;
        const hit = hitAmt !== undefined && Number(hitAmt) === Number(amt);
        const fill = hit ? `url(#${p}gold)` : c.val;
        if (hit) svg += `<rect x="56" y="${y - 14}" width="164" height="${TIER_ROW_H - 4}" rx="6" fill="${c.hitTint}" opacity=".13"/>
      <rect x="56.6" y="${y - 13.4}" width="162.8" height="${TIER_ROW_H - 5.2}" rx="5.6" fill="none" stroke="${c.stampText}" stroke-width="1" opacity=".6"/>`;
        svg += `<circle cx="${PRIZE_X - 14}" cy="${y - 4}" r="3.2" fill="${hit ? c.hi : c.dot}"/>`;
        svg += `<text x="${PRIZE_X}" y="${y}" font-family="${SANS}" font-size="13" font-weight="600" fill="${fill}">$ ${amt}</text>`;
        svg += `<text x="${ODDS_X}" y="${y}" text-anchor="end" font-family="${SANS}" font-size="11.5" font-weight="600" fill="${hit ? c.stampText : c.odds}">${fmtOdds(cnt, quantity)}</text>`;
    });
    return svg;
}

/**
 * Build a ScratchCard NFT face SVG string.
 *
 * @param {object}   o
 * @param {number}   o.hue         primary hue 1–359 (explicit; palette derived directly, no dirty-band skip)
 * @param {'fresh'|'win'|'lose'} [o.state='fresh']
 * @param {number|string} o.price  price per card in WHOLE tokens
 * @param {string}   o.name        card name
 * @param {[number,number][]} o.awards  [[prizeWholeTokens, count], ...]
 * @param {number|string} [o.tokenId='—']  footer TOKEN ID (no id yet at issue time)
 * @param {number}   o.quantity    total cards to issue (drives WIN RATE / ODDS / RTP)
 * @param {number|string} [o.bonus]  winning amount (win state)
 * @param {string}   [o.nft]       contract address shown in footer
 * @param {string}   [o.idPrefix='sc']  SVG defs id prefix
 * @returns {string} standalone <svg> markup
 */
export function buildCardFaceSvg({ hue, state = 'fresh', price, name, awards, tokenId = '—', quantity, bonus, nft, idPrefix = 'sc' }) {
    const p = idPrefix;
    nft = nft || '0x0000000000000000000000000000000000000000';
    const won = state === 'win', drawn = state === 'win' || state === 'lose';
    const db = drawn ? (won ? bonus : 0) : null;
    // Explicit hue → derive directly (trusts issuer, mirrors resolveHue non-zero path); hue 0/undefined → auto seed.
    const c = hue ? deriveFromHue(hue) : paletteOf(tokenId, name);
    const divRect = (y) => `<rect x="28" y="${y}" width="234" height="1" fill="${c.dot}" opacity=".5"/>`;

    const GAP = 15;
    const RX = 28, RW = 234, RH = 86;
    const BADGE_BOTTOM = 172;
    const DIV1_Y = BADGE_BOTTOM + GAP;
    const RY = DIV1_Y + GAP;
    const DIV2_Y = RY + RH + GAP;
    const TLABEL_Y = DIV2_Y + GAP + 9;
    const TIERS_TOP = TLABEL_Y + 24;
    const tableBottom = TIERS_TOP + awards.length * TIER_ROW_H - 14;
    const DIV3_Y = tableBottom + GAP;

    const FOOTER_CONTENT = 44, FOOTER_PAD = 26;
    const CONTRACT_ROW = GAP + GAP + 7 + 13;
    const H = Math.max(500, DIV3_Y + FOOTER_CONTENT + CONTRACT_ROW + FOOTER_PAD);
    const footTop = DIV3_Y;
    const labelY = footTop + 22, valueY = footTop + 40;
    const contractDivY = footTop + 40 + 3 + GAP;
    const contractCY = contractDivY + GAP + 7;

    let region = '', stamp = '';
    if (drawn) {
        const midY = RY + RH / 2;
        region = `<text x="${RX}" y="${midY - 22}" font-family="${SANS}" font-size="9.5" letter-spacing="3" fill="${c.labelDim}">YOUR PRIZE</text>
      <text x="${RX}" y="${midY + 16}" font-family="${SANS}" font-size="24" font-weight="700" letter-spacing="1" fill="${won ? `url(#${p}gold)` : '#5e5a50'}">$ ${won ? bonus : '0'}</text>`;
        const sy = midY;
        if (won) stamp = `<g transform="translate(214,${sy}) rotate(-12)" filter="url(#${p}glow)">
        <rect x="-44" y="-16" width="88" height="32" rx="5" fill="none" stroke="${c.stampLine}" stroke-width="1.8"/>
        <text x="0" y="5" text-anchor="middle" font-family="${SANS}" font-size="13" font-weight="700" letter-spacing="2" fill="${c.stampText}">WINNER</text></g>`;
        else stamp = `<g transform="translate(214,${sy}) rotate(-12)">
        <rect x="-46" y="-15" width="92" height="30" rx="5" fill="none" stroke="#56524a" stroke-width="1.5"/>
        <text x="0" y="4" text-anchor="middle" font-family="${SANS}" font-size="11.5" letter-spacing="2" fill="#6b6759">NO PRIZE</text></g>`;
    } else {
        region = `<rect x="${RX}" y="${RY}" width="${RW}" height="${RH}" rx="12" fill="${c.scratch}"/>
      <rect x="${RX + 1.4}" y="${RY + 1.4}" width="${RW - 2.8}" height="${RH - 2.8}" rx="11" fill="none" stroke="${c.odds}" stroke-width="1" opacity=".4" stroke-dasharray="5 4"/>
      <text x="145" y="${RY + RH / 2 - 2}" text-anchor="middle" font-family="${SANS}" font-size="13" font-weight="700" letter-spacing="4" fill="${c.main}">SCRATCH</text>
      <text x="145" y="${RY + RH / 2 + 16}" text-anchor="middle" font-family="${SANS}" font-size="9" letter-spacing="4" fill="${c.label}">TO  REVEAL</text>`;
    }

    const tiersSvg = tierRows(p, awards, TIERS_TOP, quantity, db === null ? undefined : (won ? db : undefined), c);

    const badgeColor = state === 'fresh' ? c.label : won ? c.stampLine : '#5e5a50';
    const badgeText = state === 'fresh' ? 'UNSCRATCHED' : won ? 'WINNER' : 'NO PRIZE';
    const pulse = state === 'fresh'
        ? `<animate attributeName="opacity" values=".3;1;.3" dur="1.7s" repeatCount="indefinite"/>`
        : '';
    const textWidth = badgeText.length * 9.2 - 3;
    const startX = 153 - (textWidth + 8) / 2, dotCx = startX - 8;
    const badgeBody = `<circle cx="${dotCx.toFixed(1)}" cy="165" r="3" fill="${badgeColor}">${pulse}</circle>
    <text x="${startX.toFixed(1)}" y="169" text-anchor="start" font-family="${SANS}" font-size="9.5" letter-spacing="3" fill="${badgeColor}">${badgeText}</text>`;
    const badge = won ? `<g filter="url(#${p}glow)">${badgeBody}</g>` : badgeBody;

    const op = state === 'lose' ? '.82' : '1';
    // Truncate the RAW name first, THEN escape. Escaping first can split an entity (e.g. "&amp;")
    // at the 17-char boundary → a bare "&" → invalid XML → the preview fails to render. This order
    // also matches the contract's NFTMeta (UTF-8-safe truncate, then escape).
    const nmRaw = String(name ?? '');
    const nm = escapeXml(nmRaw.length > 18 ? nmRaw.slice(0, 17) + '…' : nmRaw);
    const nftAddr = escapeXml(nft);

    return `<svg width="290" height="${H}" viewBox="0 0 290 ${H}" xmlns="http://www.w3.org/2000/svg">
  <defs>${defs(p, won, c)}</defs>
  <g opacity="${op}">
    <rect x="2" y="2" width="286" height="${H - 4}" rx="26" fill="url(#${p}bg)"/>
    ${bgPattern(H, c)}
    ${won ? `<rect x="2" y="2" width="286" height="${H - 4}" rx="26" fill="url(#${p}halo)"/>` : ''}
    <rect x="7" y="7" width="276" height="${H - 14}" rx="22" fill="none" stroke="url(#${p}gold)" stroke-width="1.6"/>
    <rect x="13" y="13" width="264" height="${H - 26}" rx="17" fill="none" stroke="${c.main}" stroke-width=".6" opacity=".28"/>
    ${[[22, 22, 1, 1], [268, 22, -1, 1], [22, H - 22, 1, -1], [268, H - 22, -1, -1]].map(([x, yy, sx, sy]) =>
        `<path d="M ${x} ${yy + 14 * sy} V ${yy} H ${x + 14 * sx}" fill="none" stroke="url(#${p}gold)" stroke-width="1.4"/>`).join('')}

    <text x="145" y="42" text-anchor="middle" font-family="${SANS}" font-size="8.5" letter-spacing="5" fill="${c.label}">SCRATCH CARD</text>
    <text x="145" y="74" text-anchor="middle" font-family="${SANS}" font-size="24" font-weight="700" letter-spacing="1.5" fill="url(#${p}gold)">${nm}</text>
    <rect x="40" y="86" width="210" height="1" fill="url(#${p}goldH)"/>

    <text x="145" y="110" text-anchor="middle" font-family="${SANS}" font-size="8.5" letter-spacing="3" fill="${c.labelDim}">DENOMINATION</text>
    <text x="145" y="142" text-anchor="middle" font-family="${SANS}" font-size="27" font-weight="700" letter-spacing="1" fill="url(#${p}gold)">$ ${price}</text>
    ${badge}

    ${divRect(DIV1_Y)}

    ${region}
    ${stamp}

    ${divRect(DIV2_Y)}
    <text x="${PRIZE_X - 14}" y="${TLABEL_Y}" font-family="${SANS}" font-size="9" letter-spacing="2" fill="${c.label}">PRIZE</text>
    <text x="${ODDS_X}" y="${TLABEL_Y}" text-anchor="end" font-family="${SANS}" font-size="9" letter-spacing="1.5" fill="${c.label}">ODDS</text>
    ${tiersSvg}

    ${divRect(footTop)}
    <g font-family="${SANS}">
      <text x="40"  y="${labelY}" font-size="8.5" letter-spacing="1.5" fill="${c.footLabel}">TOKEN ID</text>
      <text x="40"  y="${valueY}" font-size="12" font-weight="600" fill="${c.valBright}">#${escapeXml(tokenId)}</text>
      <text x="145" y="${labelY}" text-anchor="middle" font-size="8.5" letter-spacing="1.2" fill="${c.footLabel}">WIN RATE</text>
      <text x="145" y="${valueY}" text-anchor="middle" font-size="12" font-weight="600" fill="${c.valBright}">${fmtWinRate(awards, quantity)}</text>
      <text x="250" y="${labelY}" text-anchor="end" font-size="8.5" letter-spacing="1.2" fill="${c.footLabel}">RTP</text>
      <text x="250" y="${valueY}" text-anchor="end" font-size="12" font-weight="600" fill="${c.valBright}">${fmtRTP(awards, price, quantity)}</text>
    </g>

    <rect x="28" y="${contractDivY}" width="234" height="1" fill="${c.dot}" opacity=".28"/>
    <text x="40" y="${contractCY}" font-family="${SANS}" font-size="8" letter-spacing="1.5" fill="${c.footLabel}">CONTRACT</text>
    <text x="40" y="${contractCY + 13}" font-family="monospace" font-size="8" letter-spacing=".2" fill="${c.footLabel}">${nftAddr}</text>
  </g>
</svg>`;
}
