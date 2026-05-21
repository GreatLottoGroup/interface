'use client';

import { cn } from '@/lib/cn'

// A label+value row for stat lists inside Cards.
// Used by explore, dao, investment, channel — anywhere we list on-chain metrics.
export default function Metric({ label, children, align = 'between', className }) {
    return (
        <div
            className={cn(
                'flex items-center gap-3 py-1.5',
                align === 'between' ? 'justify-between' : 'justify-start',
                'flex-wrap',
                className
            )}
        >
            <span className="text-xs uppercase tracking-wider text-fg-muted shrink-0">
                {label}
            </span>
            <span className="text-right">{children}</span>
        </div>
    );
}

export function MetricList({ children, className }) {
    return (
        <div className={cn('flex flex-col divide-y divide-white/[0.04]', className)}>
            {children}
        </div>
    );
}
