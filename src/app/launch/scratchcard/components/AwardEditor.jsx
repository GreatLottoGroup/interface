'use client';

import { useTranslations } from 'next-intl';
import { Plus, Trash2, AlertTriangle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { inputBase } from '@/launch/components/inputStyles';

import { MAX_AWARD_TIERS, normalizeAwards, getTotalBonus } from '@/launch/scratchcard/lib/awards';

/**
 * Awards editor — controlled component for an array of `[prize, count]` rows.
 *
 * Rows are HUMAN-READABLE: `prize` is "100" / "1.5" in `coinName`'s natural
 * units; `count` is integer. The page wrapper converts these to token smallest
 * units via `parseAmount(decimals)` before sending on-chain or running stats.
 *
 * Subtotal column is a pure UX preview ("100 USDC × 5 = 500 USDC") and stays
 * in human units — no token-decimals encoding here.
 *
 * @param {object} props
 * @param {Array<{prize: string, count: string}>} props.rows
 * @param {(rows: Array) => void} props.onChange
 * @param {bigint|number|string} props.quantity   — total card supply for sum-checks
 * @param {string} [props.coinName]               — display-only coin label, e.g. "USDC"
 */
export default function AwardEditor({ rows, onChange, quantity, coinName = '' }) {
    const t = useTranslations('ScratchCard.awardEditor');
    const setRow = (i, patch) => {
        const next = rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r));
        onChange(next);
    };
    const removeRow = (i) => onChange(rows.filter((_, idx) => idx !== i));
    const addRow = () => onChange([...rows, { prize: '', count: '' }]);

    // Form-level validation operates on raw human strings; canonical token-unit
    // validation happens in the page wrapper (after parseAmount conversion) via
    // lib/awards.js — that's the source of truth for on-chain submission.
    const validation = validateRowsHuman(rows, quantity);
    const winningCount = sumCounts(rows);
    const emptyCount = (() => {
        try {
            const q = BigInt(quantity || 0);
            return q > winningCount ? q - winningCount : 0n;
        } catch {
            return 0n;
        }
    })();
    const reachedMax = rows.length >= MAX_AWARD_TIERS;

    return (
        <div className="space-y-3">
            <div className="overflow-x-auto rounded-md border border-border-subtle bg-bg-overlay/30">
                <table className="min-w-full text-sm">
                    <thead>
                        <tr className="text-xs uppercase tracking-wider text-fg-muted border-b border-border-subtle">
                            <th className="text-left font-medium px-3 py-2 w-10">#</th>
                            <th className="text-left font-medium px-3 py-2">{t('prizePerTicket')}</th>
                            <th className="text-left font-medium px-3 py-2">{t('count')}</th>
                            <th className="text-right font-medium px-3 py-2">{t('subtotal')}</th>
                            <th className="text-right font-medium px-3 py-2 w-12"></th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.length === 0 && (
                            <tr>
                                <td colSpan={5} className="px-3 py-6 text-center text-fg-muted text-xs">
                                    {t('emptyHint')}
                                </td>
                            </tr>
                        )}
                        {rows.map((row, i) => {
                            const sub = safeSubtotal(row.prize, row.count);
                            return (
                                <tr key={i} className="border-b border-border-subtle/60 last:border-b-0">
                                    <td className="px-3 py-2 text-fg-muted font-mono">{i + 1}</td>
                                    <td className="px-3 py-2">
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            placeholder={t('prizePlaceholder')}
                                            value={row.prize}
                                            // Whole tokens only — the contract stores award prizes as integer
                                            // token counts (scaled on-chain), so a fractional prize would be
                                            // silently floored at submit. Keep prize integer-only like count.
                                            onChange={(e) => setRow(i, { prize: digitsOnly(e.target.value, true) })}
                                            className={inputCls}
                                            aria-label={t('ariaPrize', { tier: i + 1 })}
                                        />
                                    </td>
                                    <td className="px-3 py-2">
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            placeholder={t('countPlaceholder')}
                                            value={row.count}
                                            onChange={(e) => setRow(i, { count: digitsOnly(e.target.value, true) })}
                                            className={inputCls}
                                            aria-label={t('ariaCount', { tier: i + 1 })}
                                        />
                                    </td>
                                    <td className="px-3 py-2 text-right text-fg-muted font-mono text-xs">
                                        {sub != null ? `${formatHuman(sub)}${coinName ? ' ' + coinName : ''}` : '—'}
                                    </td>
                                    <td className="px-3 py-2 text-right">
                                        <button
                                            type="button"
                                            onClick={() => removeRow(i)}
                                            className="text-fg-muted hover:text-danger transition-colors"
                                            aria-label={t('ariaRemove', { tier: i + 1 })}
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </td>
                                </tr>
                            );
                        })}
                        {/* Empty (派生展示) */}
                        <tr className="bg-white/[0.02] text-xs italic text-fg-muted">
                            <td className="px-3 py-2 font-mono">—</td>
                            <td className="px-3 py-2">{t('emptyRow')}</td>
                            <td className="px-3 py-2 font-mono">{emptyCount.toString()}</td>
                            <td className="px-3 py-2 text-right">—</td>
                            <td></td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <div className="flex items-center justify-between gap-3 flex-wrap">
                <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={addRow}
                    disabled={reachedMax}
                    className="gap-1.5"
                >
                    <Plus size={14} />
                    {t('addTier')}{reachedMax && ` ${t('maxSuffix', { max: MAX_AWARD_TIERS })}`}
                </Button>
                <div className="text-xs text-fg-muted font-mono">
                    {t('footerSummary', {
                        tiers: rows.length,
                        max: MAX_AWARD_TIERS,
                        winning: winningCount.toString(),
                        quantity: String(quantity ?? '—'),
                    })}
                </div>
            </div>

            {!validation.ok && (
                <div
                    data-testid="award-validation-error"
                    data-code={validation.code}
                    className="flex items-start gap-2 text-xs text-warning bg-warning/10 border border-warning/30 rounded-md px-3 py-2"
                >
                    <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                    <div>
                        <div className="font-medium">{t(`errTitle.${validation.code}`)}</div>
                        <div className="opacity-80">{t(`errMsg.${validation.msgKey}`, validation.values)}</div>
                    </div>
                </div>
            )}
        </div>
    );
}

const inputCls = cn(inputBase, 'w-full max-w-[160px] px-2 py-1.5');

/** Strip non-digits (and an optional leading minus / dot — count is integer-only). */
function digitsOnly(v, integerOnly) {
    if (typeof v !== 'string') return '';
    if (integerOnly) return v.replace(/[^0-9]/g, '');
    // accept decimal point for prize (display will format)
    return v.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
}

function sumCounts(rows) {
    let sum = 0n;
    for (const r of rows) {
        try {
            if (r.count !== '' && r.count != null) sum += BigInt(r.count);
        } catch {
            // ignore parse errors during typing
        }
    }
    return sum;
}

/**
 * Compute prize × count as a Number (sufficient precision for UX preview,
 * subtotals are display-only and never cross the wire). Returns null on parse
 * failure.
 */
function safeSubtotal(prize, count) {
    if (!prize || !count) return null;
    const p = Number(prize);
    const c = Number(count);
    if (!Number.isFinite(p) || !Number.isFinite(c) || p < 0 || c < 0) return null;
    return p * c;
}

/** Display a number with up to 6 decimals, trimming trailing zeros. */
function formatHuman(n) {
    if (!Number.isFinite(n)) return '—';
    if (n === 0) return '0';
    const fixed = n.toFixed(6).replace(/\.?0+$/, '');
    return fixed === '' ? '0' : fixed;
}

/**
 * Form-level validation on human input. Mirrors the codes from
 * AwardUtils.sol so error UX is consistent, but tolerates decimal prize input
 * that hasn't been converted to token units yet.
 */
/**
 * Returns a structured result the component localizes: `code` picks the title,
 * `msgKey` + `values` pick the templated message (see ScratchCard.awardEditor
 * errTitle/errMsg). Codes mirror AwardUtils.sol; tiers are reported 1-based to
 * match the visible "#" column.
 */
function validateRowsHuman(rows, quantity) {
    if (!Array.isArray(rows)) return { ok: true };
    if (rows.length > MAX_AWARD_TIERS) {
        return {
            ok: false,
            code: 'ErrorAwardLengthExceedsLimit',
            msgKey: 'lengthExceeds',
            values: { length: rows.length, max: MAX_AWARD_TIERS },
        };
    }
    let sumCount = 0n;
    for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (!r) continue;
        const prize = (r.prize ?? '').trim();
        const count = (r.count ?? '').trim();
        if (prize === '' && count === '') continue; // empty rows are filtered at submit
        const p = Number(prize);
        if (!Number.isFinite(p) || p <= 0) {
            return {
                ok: false,
                code: 'ErrorAwardEntryInvalid',
                msgKey: 'prizePositive',
                values: { tier: i + 1 },
            };
        }
        let c;
        try { c = BigInt(count); } catch { c = -1n; }
        if (c <= 0n) {
            return {
                ok: false,
                code: 'ErrorAwardEntryInvalid',
                msgKey: 'countPositive',
                values: { tier: i + 1 },
            };
        }
        sumCount += c;
    }
    let q;
    try { q = BigInt(quantity || 0); } catch { q = 0n; }
    if (sumCount >= q) {
        return {
            ok: false,
            code: 'ErrorAwardCountNotLessThanQuantity',
            msgKey: 'countLtQuantity',
            values: { sum: sumCount.toString(), quantity: q.toString() },
        };
    }
    return { ok: true };
}

export { getTotalBonus, normalizeAwards };
