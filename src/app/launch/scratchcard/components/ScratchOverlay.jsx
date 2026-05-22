'use client';

import { useState } from 'react';
import { Sparkles } from 'lucide-react';

import { cn } from '@/lib/cn';

/**
 * MVP "scratch to reveal" stub. Renders an opaque foil-style cover above the
 * children; pressing the button removes the cover and reveals the value.
 *
 * The cover is fully opaque (not blur+opacity) so the prize amount is NOT
 * legible in the DOM before the user reveals — important when tickets are
 * displayed in a list and the user might want to enjoy the reveal one by one.
 *
 * M4 will replace the cover with a Canvas mask + pointer-trail erase
 * animation. The component contract (`children` underneath, `onReveal` fired
 * once on first reveal) stays the same so call sites don't need to change.
 */
export default function ScratchOverlay({ children, onReveal, label = 'Scratch to reveal', className, disabled }) {
    const [revealed, setRevealed] = useState(false);

    const reveal = () => {
        if (disabled || revealed) return;
        setRevealed(true);
        onReveal?.();
    };

    return (
        <div className={cn('relative w-full h-full', className)}>
            <div
                className="w-full h-full"
                aria-hidden={!revealed}
                // When still covered we mark the inner subtree as not interactive AND
                // visually invisible (opacity 0 keeps it in the layout for sizing).
                style={!revealed ? { opacity: 0, pointerEvents: 'none' } : undefined}
            >
                {children}
            </div>
            {!revealed && (
                <button
                    type="button"
                    onClick={reveal}
                    disabled={disabled}
                    className={cn(
                        'absolute inset-0 flex items-center justify-center',
                        'rounded-md',
                        // Fully opaque foil-style cover. Two stacked gradients give a
                        // brushed-metal feel without revealing what's underneath.
                        'bg-gradient-to-br from-accent-cyan/35 via-accent-cyan/20 to-bg-overlay',
                        'before:absolute before:inset-0 before:rounded-md',
                        'before:bg-[linear-gradient(110deg,transparent_30%,rgba(255,255,255,0.08)_50%,transparent_70%)]',
                        'border-2 border-dashed border-accent-cyan/40',
                        'hover:border-accent-cyan/70 hover:from-accent-cyan/45',
                        'transition-all overflow-hidden',
                        disabled && 'opacity-50 cursor-not-allowed',
                    )}
                >
                    <span className="relative inline-flex items-center gap-2 text-accent-cyan font-mono text-sm uppercase tracking-wider">
                        <Sparkles size={16} />
                        {label}
                    </span>
                </button>
            )}
        </div>
    );
}
