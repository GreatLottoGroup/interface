'use client';

import { useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';

import { cn } from '@/lib/cn';

/**
 * Product-agnostic centered modal dialog rendered in a portal.
 *
 * Backdrop click or Escape closes (→ `onClose`); body scroll is locked while open.
 * Mirrors the portal/scroll-lock pattern of `NftSvgImage`'s lightbox.
 *
 * Intentionally a BARE shell — NO title bar / close ×. Content that needs a header
 * or explicit close control (e.g. `DrawGate`, which already has its own title + X)
 * owns it, so we never double up close controls.
 *
 * `closable` (default true): when false, backdrop click and Escape do NOT close.
 * Use to honor a child that must not be dismissed mid-operation (e.g. DrawGate
 * disables its own X while a draw tx is in flight — pass `closable={!busy}`).
 * `panelClassName` overrides the default panel box (width / padding).
 */
export default function Modal({ open, onClose, children, ariaLabel = 'Dialog', panelClassName, testId = 'modal', closable = true }) {
    const close = useCallback(() => { if (closable) onClose?.(); }, [closable, onClose]);

    // Escape-to-close + body scroll lock while open.
    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => { if (e.key === 'Escape') close(); };
        window.addEventListener('keydown', onKey);
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            window.removeEventListener('keydown', onKey);
            document.body.style.overflow = prevOverflow;
        };
    }, [open, close]);

    if (!open || typeof document === 'undefined') return null;

    return createPortal(
        <div
            role="dialog"
            aria-modal="true"
            aria-label={ariaLabel}
            data-testid={testId}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
            {/* Backdrop is a real button → keyboard-accessible close; clicking around the
                panel closes. The panel sits above it (z-10). */}
            <button
                type="button"
                onClick={close}
                aria-label="Close"
                data-testid={`${testId}-backdrop`}
                className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />
            <div
                className={cn(
                    'relative z-10 w-full max-w-md max-h-[90vh] overflow-y-auto rounded-lg border border-border-subtle bg-bg-base p-4 shadow-2xl',
                    panelClassName,
                )}
            >
                {children}
            </div>
        </div>,
        document.body,
    );
}
