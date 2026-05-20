'use client';

import { useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';

import WriteBtn from '@/launch/components/writeBtn';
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

    return (
        <div
            className={cn(
                'relative rounded-lg border border-border-subtle',
                'bg-gradient-to-b from-white/[0.03] to-white/[0.01]',
                'backdrop-blur-sm',
                'p-5 md:p-6',
                className
            )}
        >
            {reload && (
                <div className="absolute right-4 top-4">
                    <WriteBtn
                        action={reloadExecute}
                        isLoading={isReloading}
                        variant="ghost"
                        size="sm"
                        hasLoadingProgress={false}
                    >
                        <RefreshCw size={14} className={cn(isReloading && 'animate-spin')} />
                        <span>Reload</span>
                    </WriteBtn>
                </div>
            )}

            {(title || subTitle) && (
                <div className="mb-3 flex items-center gap-2 pr-24">
                    {title && (
                        <h3 className="text-base md:text-lg font-semibold leading-tight">
                            {title}
                        </h3>
                    )}
                    {subTitle && (
                        <span className={cn(
                            'inline-flex items-center px-2 py-0.5 rounded-md',
                            'bg-bg-overlay border border-border-subtle',
                            'text-xs text-fg-secondary'
                        )}>
                            {subTitle}
                        </span>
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
