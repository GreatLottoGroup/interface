'use client';

import { useContext, useState } from 'react';
import { Loader2, Check, ChevronDown } from 'lucide-react';

import { coinIcon } from '@/launch/components/coinShow';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Sheet, SheetTrigger, SheetContent } from '@/components/ui/sheet';
import { IsMobileContext } from '@/hooks/mediaQueryContext';
import { cn } from '@/lib/cn';

export default function CoinPicker({
    value,
    options,
    onChange,
    disabled,
    isLoading,
    placeholder = 'Select coin',
    getSubLabel,
    sheetTitle = 'Select coin',
    triggerClassName,
}) {
    const isMobile = useContext(IsMobileContext);
    const [open, setOpen] = useState(false);

    const trigger = (
        <button
            type="button"
            data-testid="coin-picker"
            disabled={disabled || isLoading}
            className={cn(
                'w-full h-10 pl-3 pr-3 rounded-md inline-flex items-center justify-between gap-2',
                'border border-border-subtle bg-bg-overlay text-fg text-sm',
                'hover:border-border-strong transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan',
                'disabled:opacity-60 disabled:cursor-not-allowed',
                triggerClassName
            )}
        >
            <span className="inline-flex items-center min-w-0">
                {value ? (
                    <>
                        {coinIcon(value)}
                        <span className="font-medium truncate">{value}</span>
                        {getSubLabel && (
                            <span className="ml-2 font-mono text-xs text-fg-muted truncate">
                                {getSubLabel(value)}
                            </span>
                        )}
                    </>
                ) : (
                    <span className="text-fg-muted">{placeholder}</span>
                )}
            </span>
            <span aria-hidden className="text-fg-muted shrink-0">
                {isLoading ? <Loader2 size={14} className="animate-spin" /> : <ChevronDown size={14} />}
            </span>
        </button>
    );

    const list = (
        <ul className="py-1 max-h-[60vh] overflow-y-auto">
            {options.length === 0 && (
                <li className="px-3 py-3 text-sm text-fg-muted text-center">No coins available</li>
            )}
            {options.map((name) => {
                const active = value === name;
                return (
                    <li key={name}>
                        <button
                            type="button"
                            onClick={() => { onChange(name); setOpen(false); }}
                            className={cn(
                                'w-full flex items-center gap-2 px-3 py-2.5 text-sm',
                                'hover:bg-bg-overlay transition-colors',
                                active && 'text-accent-cyan'
                            )}
                        >
                            {coinIcon(name)}
                            <span className="flex-1 text-left font-medium">{name}</span>
                            {getSubLabel && (
                                <span className="font-mono text-xs text-fg-muted">
                                    {getSubLabel(name)}
                                </span>
                            )}
                            {active && <Check size={14} className="ml-1 shrink-0" />}
                        </button>
                    </li>
                );
            })}
        </ul>
    );

    if (isMobile) {
        return (
            <Sheet open={open} onOpenChange={setOpen}>
                <SheetTrigger asChild>{trigger}</SheetTrigger>
                <SheetContent srTitle={sheetTitle}>
                    <div className="px-3 py-2 border-b border-border-subtle">
                        <span className="text-xs uppercase tracking-wider text-fg-muted">{sheetTitle}</span>
                    </div>
                    {list}
                </SheetContent>
            </Sheet>
        );
    }

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>{trigger}</PopoverTrigger>
            <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                {list}
            </PopoverContent>
        </Popover>
    );
}
