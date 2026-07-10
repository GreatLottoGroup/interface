'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';

import { cn } from '@/lib/cn';

/**
 * Canvas-based "scratch to reveal" overlay.
 *
 * Renders an opaque foil canvas above `children`; a pointer / touch trail
 * erases pixels via `globalCompositeOperation = 'destination-out'`. On pointer
 * up (lift), if the erased ratio crosses threshold, the overlay auto-reveals
 * the children and fires `onReveal` exactly once.
 *
 * Auto-reveal triggers ONLY on pointer up — not mid-drag — so the user
 * decides when to lift, mirroring physical scratchcards. This also avoids
 * costly getImageData sampling on every pointermove.
 *
 * Fallbacks:
 *   - jsdom / very old browsers without `getContext('2d')` → render the
 *     original opaque button cover (M3 behaviour).
 *   - Keyboard / a11y → focusable button reveals instantly (label matches
 *     visible text so screen reader and sighted users hear/read the same).
 */

const REVEAL_THRESHOLD = 0.55;
const SAMPLE_STEP = 8;
// Brush radius scales with container — small tickets get small brushes,
// large card panels get big ones. Clamped so it stays usable.
const BRUSH_BASE_FRACTION = 0.18;
const BRUSH_MIN_PX = 12;
const BRUSH_MAX_PX = 36;

function FoilCover({ label, disabled, onReveal, className, revealTestId }) {
    return (
        <button
            type="button"
            data-testid={revealTestId}
            onClick={() => !disabled && onReveal?.()}
            disabled={disabled}
            className={cn(
                'absolute inset-0 flex items-center justify-center rounded-md',
                'bg-gradient-to-br from-accent-cyan/35 via-accent-cyan/20 to-bg-overlay',
                'before:absolute before:inset-0 before:rounded-md',
                'before:bg-[linear-gradient(110deg,transparent_30%,rgba(255,255,255,0.08)_50%,transparent_70%)]',
                'border-2 border-dashed border-accent-cyan/40',
                'hover:border-accent-cyan/70 hover:from-accent-cyan/45',
                'transition-all overflow-hidden',
                disabled && 'opacity-50 cursor-not-allowed',
                className,
            )}
        >
            <span className="relative inline-flex items-center gap-2 text-accent-cyan font-mono text-sm uppercase tracking-wider">
                <Sparkles size={16} />
                {label}
            </span>
        </button>
    );
}

export default function ScratchOverlay({ children, onReveal, label = 'Scratch to reveal', className, disabled, revealTestId }) {
    const containerRef = useRef(null);
    const canvasRef = useRef(null);
    const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });
    const brushRef = useRef(BRUSH_MIN_PX);
    const isPointerDownRef = useRef(false);
    const lastPointRef = useRef(null);

    const [revealed, setRevealed] = useState(false);
    const [canvasSupported, setCanvasSupported] = useState(true);

    const onRevealRef = useRef(onReveal);
    onRevealRef.current = onReveal;

    const triggerReveal = useCallback(() => {
        setRevealed((prev) => {
            if (!prev) onRevealRef.current?.();
            return true;
        });
    }, []);

    /**
     * Paint the foil cover. If `force` is false and container size is unchanged,
     * skip — this is the M1 fix: ResizeObserver previously wiped scratch progress
     * any time the container reflowed (orientation, breakpoint). Now we only
     * repaint when the dimensions actually change.
     */
    const paintFoil = useCallback((force = true) => {
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) return false;
        let ctx = null;
        try {
            // jsdom has getContext as a function but it throws on call — guard both.
            ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
        } catch {
            ctx = null;
        }
        if (!ctx) return false;

        const dpr = Math.max(window.devicePixelRatio || 1, 1);
        const rect = container.getBoundingClientRect();
        const w = Math.max(1, Math.round(rect.width));
        const h = Math.max(1, Math.round(rect.height));
        const prev = sizeRef.current;
        if (!force && prev.w === w && prev.h === h && prev.dpr === dpr) {
            return true;
        }

        canvas.width = Math.max(1, Math.round(w * dpr));
        canvas.height = Math.max(1, Math.round(h * dpr));
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        sizeRef.current = { w, h, dpr };
        brushRef.current = Math.max(BRUSH_MIN_PX, Math.min(BRUSH_MAX_PX, h * BRUSH_BASE_FRACTION));

        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.scale(dpr, dpr);

        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#1a3a4d');
        grad.addColorStop(0.5, '#2c6577');
        grad.addColorStop(1, '#0e1d27');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Vertical sheen lines spaced every 16px across the visible area.
        // (Earlier code iterated from -h to w+h hoping for a diagonal effect;
        //  with vertical fillRect the off-canvas portion is wasted — keep it
        //  bounded.)
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        for (let i = 0; i < w; i += 16) {
            ctx.fillRect(i, 0, 4, h);
        }

        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        for (let i = 0; i < 22; i += 1) {
            const x = (i * 37) % w;
            const y = (i * 71) % h;
            ctx.beginPath();
            ctx.arc(x, y, 1.2, 0, Math.PI * 2);
            ctx.fill();
        }
        return true;
    }, []);

    const sampleErased = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return 0;
        let ctx;
        try { ctx = canvas.getContext('2d'); } catch { return 0; }
        if (!ctx) return 0;
        const W = canvas.width;
        const H = canvas.height;
        if (W === 0 || H === 0) return 0;
        try {
            const data = ctx.getImageData(0, 0, W, H).data;
            let cleared = 0;
            let total = 0;
            for (let y = 0; y < H; y += SAMPLE_STEP) {
                for (let x = 0; x < W; x += SAMPLE_STEP) {
                    const idx = (y * W + x) * 4 + 3;
                    if (data[idx] < 32) cleared += 1;
                    total += 1;
                }
            }
            return total === 0 ? 0 : cleared / total;
        } catch {
            return 0;
        }
    }, []);

    const eraseAt = useCallback((x, y) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        let ctx;
        try { ctx = canvas.getContext('2d'); } catch { return; }
        if (!ctx) return;
        const r = brushRef.current;
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = '#000';
        ctx.strokeStyle = '#000';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        const last = lastPointRef.current;
        if (last) {
            ctx.lineWidth = r * 2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(last.x, last.y);
            ctx.lineTo(x, y);
            ctx.stroke();
        }
        lastPointRef.current = { x, y };
    }, []);

    useEffect(() => {
        if (revealed || disabled) return undefined;
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) return undefined;

        const ok = paintFoil(true);
        if (!ok) {
            setCanvasSupported(false);
            return undefined;
        }

        // M1: only repaint when size actually changes — preserves user scratch.
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => paintFoil(false)) : null;
        ro?.observe(container);

        const localPoint = (evt) => {
            const rect = canvas.getBoundingClientRect();
            return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
        };

        const onDown = (e) => {
            isPointerDownRef.current = true;
            lastPointRef.current = null;
            const p = localPoint(e);
            eraseAt(p.x, p.y);
            try { canvas.setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
        };
        const onMove = (e) => {
            if (!isPointerDownRef.current) return;
            if (e.cancelable) e.preventDefault();
            const p = localPoint(e);
            eraseAt(p.x, p.y);
            // m2: skip per-move getImageData sampling — measured on pointer up.
        };
        const onUp = () => {
            if (!isPointerDownRef.current) return;
            isPointerDownRef.current = false;
            lastPointRef.current = null;
            if (sampleErased() >= REVEAL_THRESHOLD) triggerReveal();
        };

        canvas.addEventListener('pointerdown', onDown);
        canvas.addEventListener('pointermove', onMove);
        // n1: window-level pointerup so a drag that exits the canvas before
        // release still ends cleanly + triggers the threshold check.
        window.addEventListener('pointerup', onUp);
        canvas.addEventListener('pointercancel', onUp);

        return () => {
            ro?.disconnect();
            canvas.removeEventListener('pointerdown', onDown);
            canvas.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            canvas.removeEventListener('pointercancel', onUp);
        };
    }, [revealed, disabled, paintFoil, eraseAt, sampleErased, triggerReveal]);

    return (
        <div ref={containerRef} className={cn('relative w-full h-full', className)}>
            <div
                className="w-full h-full"
                aria-hidden={!revealed}
                style={!revealed ? { opacity: 0, pointerEvents: 'none' } : undefined}
            >
                {children}
            </div>
            {!revealed && (
                canvasSupported ? (
                    <>
                        <canvas
                            ref={canvasRef}
                            role="img"
                            aria-label={label}
                            className={cn(
                                'absolute inset-0 rounded-md cursor-grab active:cursor-grabbing touch-none select-none',
                                disabled && 'opacity-50 pointer-events-none',
                            )}
                        />
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                            <span className="inline-flex items-center gap-2 text-white/85 font-mono text-sm uppercase tracking-wider drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]">
                                <Sparkles size={16} />
                                {label}
                            </span>
                        </div>
                        {/* m4: keyboard fallback — visible text matches aria-label
                            so sighted and screen-reader users get identical strings. */}
                        <button
                            type="button"
                            data-testid={revealTestId}
                            onClick={triggerReveal}
                            disabled={disabled}
                            aria-label={label}
                            className="sr-only focus:not-sr-only focus:absolute focus:inset-0 focus:flex focus:items-center focus:justify-center focus:rounded-md focus:outline focus:outline-2 focus:outline-accent-cyan focus:bg-bg-overlay/60"
                        >
                            {label}
                        </button>
                    </>
                ) : (
                    <FoilCover label={label} disabled={disabled} onReveal={triggerReveal} revealTestId={revealTestId} />
                )
            )}
        </div>
    );
}
