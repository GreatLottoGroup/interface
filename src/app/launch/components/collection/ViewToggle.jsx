'use client';

import { Grid3x3, List } from 'lucide-react';

import { cn } from '@/lib/cn';

export default function ViewToggle({ current, onChange, gridTitle, listTitle, className }) {
    return (
        <div className={cn('inline-flex items-center gap-1', className)}>
            {[
                { v: 'grid', icon: Grid3x3, title: gridTitle ?? 'Grid' },
                { v: 'list', icon: List, title: listTitle ?? 'List' },
            ].map(({ v, icon: Icon, title }) => (
                <button
                    key={v}
                    type="button"
                    onClick={() => onChange(v)}
                    className={cn(
                        'p-1.5 rounded',
                        current === v
                            ? 'text-fg bg-bg-overlay shadow-[inset_0_0_0_1px_var(--border-subtle)]'
                            : 'text-fg-muted hover:text-fg hover:bg-bg-overlay/60'
                    )}
                    title={title}
                >
                    <Icon size={14} />
                </button>
            ))}
        </div>
    );
}
