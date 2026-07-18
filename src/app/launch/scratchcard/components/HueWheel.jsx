'use client';

// Hue-ring color picker. The ScratchCard contract stores a single uint16 hue (0–359) and
// derives the whole palette from it, so "picking a color" is really "picking a hue" — a ring
// maps to that 1:1. Drag around the ring (or use the rainbow slider / arrow keys) to choose.
//
// onChange always emits an integer in [1, 359]: hue 0 is the contract's "auto-derive" sentinel,
// so it is remapped to 1 (visually ≈ pure red) to keep the chosen hue explicit.

import { useCallback, useRef } from 'react';
import { cn } from '@/lib/cn';

const WHEEL = 176; // px
const RING = 24; // ring thickness
const THUMB = 18;
const R_THUMB = WHEEL / 2 - RING / 2; // thumb-center radius

const RING_GRADIENT =
    'conic-gradient(hsl(0 70% 55%), hsl(60 70% 55%), hsl(120 70% 55%), hsl(180 70% 55%), hsl(240 70% 55%), hsl(300 70% 55%), hsl(360 70% 55%))';

/** clamp raw angle to the explicit-hue range [1,359] (0 = auto sentinel).
 *  Note the trailing `% 360`: a near-360 float (e.g. 359.6, or -0.2 → 359.8) rounds UP to 360,
 *  which the contract would treat as hue % 360 = 0 (auto). Fold 360 back to 0, then to 1. */
export function normalizeHue(raw) {
    let h = Math.round(((raw % 360) + 360) % 360) % 360;
    if (h === 0) h = 1;
    return h;
}

export default function HueWheel({ hue = 46, onChange, ariaLabel = 'Hue color wheel' }) {
    const ringRef = useRef(null);

    const emitFromPoint = useCallback(
        (clientX, clientY) => {
            const el = ringRef.current;
            if (!el || !onChange) return;
            const rect = el.getBoundingClientRect();
            const cx = rect.left + rect.width / 2;
            const cy = rect.top + rect.height / 2;
            const dx = clientX - cx;
            const dy = clientY - cy;
            // conic-gradient starts at top (12 o'clock) and goes clockwise → angle = atan2(dx, -dy).
            const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
            onChange(normalizeHue(deg));
        },
        [onChange],
    );

    const onPointerDown = useCallback(
        (e) => {
            e.currentTarget.setPointerCapture?.(e.pointerId);
            emitFromPoint(e.clientX, e.clientY);
        },
        [emitFromPoint],
    );

    const onPointerMove = useCallback(
        (e) => {
            // only track while a pointer button is held (dragging)
            if (e.buttons === 0) return;
            emitFromPoint(e.clientX, e.clientY);
        },
        [emitFromPoint],
    );

    const onKeyDown = useCallback(
        (e) => {
            if (!onChange) return;
            let delta = 0;
            if (e.key === 'ArrowRight' || e.key === 'ArrowUp') delta = 1;
            else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') delta = -1;
            else if (e.key === 'PageUp') delta = 10;
            else if (e.key === 'PageDown') delta = -10;
            else return;
            e.preventDefault();
            onChange(normalizeHue(hue + delta));
        },
        [hue, onChange],
    );

    // thumb position (clockwise from top by `hue` degrees)
    const rad = (hue * Math.PI) / 180;
    const thumbX = WHEEL / 2 + R_THUMB * Math.sin(rad);
    const thumbY = WHEEL / 2 - R_THUMB * Math.cos(rad);

    return (
        <div className="flex flex-col items-center gap-3 select-none">
            <div
                ref={ringRef}
                role="slider"
                tabIndex={0}
                aria-label={ariaLabel}
                aria-valuemin={1}
                aria-valuemax={359}
                aria-valuenow={hue}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onKeyDown={onKeyDown}
                className="relative rounded-full touch-none cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
                style={{ width: WHEEL, height: WHEEL, background: RING_GRADIENT }}
            >
                {/* punch the ring hole + show the current color in the center */}
                <div
                    className="absolute rounded-full bg-bg-base flex items-center justify-center"
                    style={{ inset: RING }}
                >
                    <div
                        className="rounded-full border border-border-subtle"
                        style={{ width: 56, height: 56, background: `hsl(${hue} 65% 52%)` }}
                    />
                </div>
                {/* draggable thumb */}
                <div
                    className="absolute rounded-full border-2 border-white shadow-md pointer-events-none"
                    style={{
                        width: THUMB,
                        height: THUMB,
                        left: thumbX - THUMB / 2,
                        top: thumbY - THUMB / 2,
                        background: `hsl(${hue} 90% 55%)`,
                    }}
                />
            </div>

            {/* rainbow slider — accessible fallback + fine control */}
            <input
                type="range"
                min={1}
                max={359}
                value={hue}
                aria-label={ariaLabel}
                onChange={(e) => onChange?.(normalizeHue(Number(e.target.value)))}
                className={cn('w-full h-2 appearance-none rounded-full cursor-pointer', 'accent-accent-cyan')}
                style={{
                    background:
                        'linear-gradient(to right, hsl(0 70% 55%), hsl(60 70% 55%), hsl(120 70% 55%), hsl(180 70% 55%), hsl(240 70% 55%), hsl(300 70% 55%), hsl(359 70% 55%))',
                }}
            />
            <span className="font-mono text-xs text-fg-muted tabular-nums">HUE {hue}</span>
        </div>
    );
}
