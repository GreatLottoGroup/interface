'use client';

import { useState, useEffect } from 'react'
import { CheckCircle2, XCircle, Info, AlertTriangle, Loader2, X } from 'lucide-react'

import { cn } from '@/lib/cn'

export function useGlobalToast() {
    const [globalToast, setGlobalToast] = useState({});
    return { globalToast, setGlobalToast };
}

const STATUS_TONE = {
    success: { Icon: CheckCircle2,   ring: 'ring-success/40',   text: 'text-success' },
    error:   { Icon: XCircle,        ring: 'ring-danger/40',    text: 'text-danger'  },
    pending: { Icon: Loader2,        ring: 'ring-warning/40',   text: 'text-warning' },
    info:    { Icon: Info,           ring: 'ring-accent-cyan/40', text: 'text-accent-cyan' },
    warning: { Icon: AlertTriangle,  ring: 'ring-warning/40',   text: 'text-warning' },
};

const AUTO_HIDE_MS = {
    success: 5000,
    info:    5000,
    warning: 8000,
    error:   15000,
    pending: 0,   // sticky until cleared / replaced
};

export function GlobalToast({ globalToast, setGlobalToast }) {

    const status = globalToast?.status;
    const message = globalToast?.message;
    const tone = STATUS_TONE[status] || STATUS_TONE.info;
    const Icon = tone.Icon;
    const isPending = status === 'pending';

    useEffect(() => {
        if (!message) return;
        const ms = AUTO_HIDE_MS[status] ?? 5000;
        if (ms <= 0) return;
        const t = setTimeout(() => setGlobalToast({}), ms);
        return () => clearTimeout(t);
    }, [globalToast, message, status, setGlobalToast]);

    if (!message) return null;

    return (
        <div
            role="status"
            aria-live="polite"
            className={cn(
                'fixed z-[9999]',
                'left-3 right-3 bottom-3 sm:left-auto sm:right-4 sm:bottom-4 sm:w-[380px]',
                'pb-[env(safe-area-inset-bottom)]'
            )}
        >
            <div
                className={cn(
                    'flex items-start gap-3 p-4 rounded-lg',
                    'bg-bg-elevated border border-border-subtle ring-1',
                    tone.ring,
                    'shadow-2xl backdrop-blur-md',
                    'animate-in slide-in-from-bottom-4 fade-in-0 duration-200'
                )}
            >
                <Icon
                    size={18}
                    className={cn('mt-0.5 shrink-0', tone.text, isPending && 'animate-spin')}
                />
                <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2 flex-wrap">
                        <span className="text-sm font-semibold capitalize">
                            {globalToast?.title ?? status ?? 'Info'}
                        </span>
                        {globalToast?.subTitle && (
                            <span className="text-xs text-fg-muted lowercase">
                                {globalToast.subTitle}
                            </span>
                        )}
                    </div>
                    <p className="mt-1 text-sm text-fg-secondary break-words first-letter:uppercase">
                        {message}
                    </p>
                </div>
                {!isPending && (
                    <button
                        type="button"
                        aria-label="Close"
                        onClick={() => setGlobalToast({})}
                        className={cn(
                            'shrink-0 -mr-1 -mt-1 h-7 w-7 grid place-items-center rounded',
                            'text-fg-muted hover:text-fg hover:bg-bg-overlay transition-colors'
                        )}
                    >
                        <X size={14} />
                    </button>
                )}
            </div>
        </div>
    );
}
