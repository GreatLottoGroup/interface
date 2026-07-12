'use client';

import { useCallback, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2, X } from 'lucide-react';

import { cn } from '@/lib/cn';
import CardSvgImage from '@/launch/scratchcard/components/CardSvgImage';
import QuantityStepper from '@/launch/scratchcard/components/QuantityStepper';
import ScratchOverlay from '@/launch/scratchcard/components/ScratchOverlay';
import EntropyFeeHint from '@/launch/components/EntropyFeeHint';

/**
 * Draw gate for a held card (openspec change: scratchcard-draw-reveal-redesign).
 *
 * Flow: pick quantity (1..maxQty) → scratch the foil → fires ONE batched
 * `draw(tokenId, N)` via `onDraw`.
 *
 * ScratchOverlay is treated as a PURE gesture detector (design F2):
 *  - its children are ONLY the static card face — never the "drawing…" placeholder
 *    (that would show on scratch, before the tx resolves). The submitting spinner is
 *    owned here and rendered on TOP after a successful submit begins.
 *  - `onReveal` is at-least-once (its side effect runs inside a setState updater,
 *    so React StrictMode can double-fire). `submittedRef` guards against a double draw (F7).
 *  - ScratchOverlay has no reset API; on failure we re-arm by bumping `attempt`
 *    which remounts it via `key` (the only in-place re-scratch path, F2).
 *
 * `onDraw(qty)` must resolve `true` when the draw was submitted (parent then closes
 * the gate + switches tab) and `false`/throw on failure (we re-arm for another scratch).
 * Held-card draws pull NO payToken (the card price was paid at buy time) — only the
 * entropy fee (F4), so we show just the fee hint, never a unit price.
 */
export default function DrawGate({ tokenId, svgSrc, coinName, maxQty, fee, onDraw, onCancel, onBusyChange }) {
    const t = useTranslations('ScratchCard');
    const [quantity, setQuantity] = useState(1);
    const [attempt, setAttempt] = useState(0);
    const [submitting, setSubmitting] = useState(false);
    const submittedRef = useRef(false);

    const cap = Math.max(1, Number(maxQty) || 1);
    const qty = Math.min(quantity, cap);

    const handleReveal = useCallback(async () => {
        if (submittedRef.current) return;      // at-least-once guard (F7)
        submittedRef.current = true;
        setSubmitting(true);
        onBusyChange?.(true);                   // tell the host (modal) not to dismiss mid-tx
        try {
            const ok = await onDraw(qty);
            if (!ok) throw new Error('draw not submitted');
            // success → parent closes the gate (unmounts this component); nothing else to do.
        } catch {
            // Re-arm: reset the guard and remount ScratchOverlay so the user can scratch again.
            submittedRef.current = false;
            setSubmitting(false);
            onBusyChange?.(false);
            setAttempt((n) => n + 1);
        }
    }, [onDraw, qty, onBusyChange]);

    return (
        <div className="flex flex-col gap-3" data-testid="draw-gate">
            <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">{t('mine.drawGate.title')}</span>
                <button
                    type="button"
                    onClick={onCancel}
                    disabled={submitting}
                    aria-label={t('common.cancel')}
                    className="text-fg-muted hover:text-fg disabled:opacity-40"
                >
                    <X size={16} />
                </button>
            </div>

            {/* Enlargeable card preview (req 8) — kept separate from the scratch strip so
                click-to-enlarge never fights the scratch drag gesture. */}
            <div className="mx-auto w-40">
                <CardSvgImage tokenId={tokenId} src={svgSrc} />
            </div>

            {/* Quantity picker: all / manual, capped at min(balance, 10). */}
            <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs uppercase tracking-wider text-fg-muted">{t('mine.drawGate.quantity')}</span>
                <QuantityStepper value={qty} onChange={setQuantity} max={cap} dataTestId="draw-gate-qty" />
                <button
                    type="button"
                    onClick={() => setQuantity(cap)}
                    disabled={submitting || qty >= cap}
                    className="text-xs text-accent-cyan hover:underline disabled:opacity-40 disabled:no-underline"
                >
                    {t('mine.drawGate.all', { n: cap })}
                </button>
            </div>

            <EntropyFeeHint
                fee={fee?.fee}
                withBuffer={fee?.withBuffer}
                loading={fee?.loading}
                error={fee?.error}
                onRefresh={fee?.refresh}
            />
            <p className="text-[0.7rem] text-fg-muted">{t('mine.drawGate.feeOnlyNote')}</p>

            {/* Scratch strip = the gesture. Children = static card face only (F2). The
                "drawing…" state is rendered on TOP here, not under the foil. */}
            <div className="relative w-full max-w-sm mx-auto aspect-[5/3] rounded-md overflow-hidden">
                <ScratchOverlay
                    key={attempt}
                    onReveal={handleReveal}
                    label={t('mine.drawGate.scratchLabel', { n: qty })}
                    disabled={submitting}
                    revealTestId="card-action-draw-confirm"
                >
                    <div className="w-full h-full flex items-center justify-center bg-bg-overlay/30">
                        {svgSrc
                            // eslint-disable-next-line @next/next/no-img-element
                            ? <img src={svgSrc} alt="" className="w-full h-full object-contain" />
                            : <span className="text-fg-muted text-sm">#{tokenId?.toString?.() ?? String(tokenId)}</span>}
                    </div>
                </ScratchOverlay>
                {submitting && (
                    <div
                        data-testid="draw-gate-submitting"
                        className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-bg-base/70 backdrop-blur-sm"
                    >
                        <Loader2 size={20} className="animate-spin text-accent-cyan" />
                        <span className="text-xs text-fg-secondary">{t('mine.drawGate.submitting')}</span>
                    </div>
                )}
            </div>
        </div>
    );
}
