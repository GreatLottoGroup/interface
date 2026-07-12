'use client';

import { Minus, Plus } from 'lucide-react';

/**
 * Shared quantity stepper (−/input/＋), clamped to [1, max].
 *
 * Extracted from card/page.js so both the purchase page and the my-cards
 * DrawGate use one control (openspec change scratchcard-draw-reveal-redesign, F3).
 * Kept presentational — the parent owns `value` and clamping semantics.
 */
export default function QuantityStepper({ value, onChange, max = 10, dataTestId }) {
    const clamp = (n) => Math.max(1, Math.min(max, n));
    return (
        <div className="h-10 inline-flex items-stretch border border-border-subtle rounded overflow-hidden" data-testid={dataTestId}>
            <button
                type="button"
                onClick={() => onChange(clamp(value - 1))}
                disabled={value <= 1}
                className="px-2 py-1 hover:bg-bg-overlay/60 disabled:opacity-40"
                aria-label="decrease"
            >
                <Minus size={12} />
            </button>
            <input
                type="number"
                value={value}
                onChange={(e) => {
                    const n = parseInt(e.target.value, 10);
                    if (Number.isNaN(n)) return;
                    onChange(clamp(n));
                }}
                className="w-12 text-center bg-bg-overlay/40 text-sm font-mono"
            />
            <button
                type="button"
                onClick={() => onChange(clamp(value + 1))}
                disabled={value >= max}
                className="px-2 py-1 hover:bg-bg-overlay/60 disabled:opacity-40"
                aria-label="increase"
            >
                <Plus size={12} />
            </button>
        </div>
    );
}
