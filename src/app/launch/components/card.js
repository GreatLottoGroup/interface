'use client';

import { useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';

import { cn } from '@/lib/cn';

export default function Card({ children, title, subTitle, reload, className }) {

    const [isReloading, setIsReloading] = useState(false);

    const reloadExecute = async () => {
        setIsReloading(true);
        try {
            await reload();
        } finally {
            setIsReloading(false);
        }
    };

    const hasHeader = title || subTitle || reload;

    return (
        <div
            className={cn(
                'rounded-lg border border-border-subtle',
                'bg-gradient-to-b from-white/[0.03] to-white/[0.01]',
                'backdrop-blur-sm',
                'p-5 md:p-6',
                className
            )}
        >
            {hasHeader && (
                <div className="mb-4 flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2 min-w-0">
                        {title && (
                            <h3 className="text-[0.78rem] font-semibold uppercase tracking-[0.18em] text-fg leading-none">
                                {title}
                            </h3>
                        )}
                        {subTitle && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-bg-overlay border border-border-subtle text-xs text-fg-secondary font-mono">
                                {subTitle}
                            </span>
                        )}
                    </div>
                    {reload && (
                        <button
                            type="button"
                            onClick={reloadExecute}
                            disabled={isReloading}
                            aria-label="Reload"
                            className={cn(
                                'inline-flex items-center justify-center shrink-0 aspect-square box-border p-0',
                                'h-9 w-9 min-h-9 min-w-9 rounded-md text-fg-muted',
                                'hover:text-fg hover:bg-bg-overlay transition-colors',
                                'disabled:opacity-50'
                            )}
                        >
                            <RefreshCw size={14} className={cn(isReloading && 'animate-spin')} />
                        </button>
                    )}
                </div>
            )}

            {isReloading ? (
                <div className="flex items-center justify-center py-6 text-fg-muted">
                    <Loader2 size={22} className="animate-spin" />
                </div>
            ) : children}
        </div>
    );
}
