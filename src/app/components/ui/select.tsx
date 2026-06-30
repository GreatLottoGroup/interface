'use client';

import { useContext, useState, type ReactNode } from 'react';
import { Loader2, Check, ChevronDown } from 'lucide-react';

import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Sheet, SheetTrigger, SheetContent } from '@/components/ui/sheet';
import { IsMobileContext } from '@/hooks/mediaQueryContext';
import { cn } from '@/lib/cn';

export type SelectOption = {
    value: string;
    label: ReactNode;
    icon?: ReactNode;       // left side (e.g., coin icon, flag)
    sublabel?: ReactNode;   // right side small (e.g., balance, hint)
    disabled?: boolean;
};

export interface SelectProps {
    value: string;
    options: SelectOption[];
    onChange: (value: string) => void;
    disabled?: boolean;
    isLoading?: boolean;
    placeholder?: string;
    sheetTitle?: string;
    triggerClassName?: string;
    panelClassName?: string;
}

// Generic Select. Desktop = Radix Popover, mobile = bottom Sheet.
// Use this anywhere you'd reach for <select>.
export default function Select({
    value,
    options,
    onChange,
    disabled,
    isLoading,
    placeholder = 'Select…',
    sheetTitle = 'Select',
    triggerClassName,
    panelClassName,
}: SelectProps) {
    const isMobile = useContext(IsMobileContext);
    const [open, setOpen] = useState(false);

    const selected = options.find((o) => o.value === value);

    const trigger = (
        <button
            type="button"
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
            <span className="inline-flex items-center min-w-0 gap-2">
                {selected ? (
                    <>
                        {selected.icon}
                        <span className="font-medium truncate">{selected.label}</span>
                        {selected.sublabel && (
                            <span className="ml-1 font-mono text-xs text-fg-muted truncate">
                                {selected.sublabel}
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
                <li className="px-3 py-3 text-sm text-fg-muted text-center">No options</li>
            )}
            {options.map((opt) => {
                const active = value === opt.value;
                return (
                    <li key={opt.value}>
                        <button
                            type="button"
                            disabled={opt.disabled}
                            onClick={() => { if (!opt.disabled) { onChange(opt.value); setOpen(false); } }}
                            className={cn(
                                'w-full flex items-center gap-2 px-3 py-2.5 text-sm text-left',
                                'hover:bg-bg-overlay transition-colors',
                                'disabled:opacity-50 disabled:cursor-not-allowed',
                                active && 'text-accent-cyan'
                            )}
                        >
                            {opt.icon}
                            <span className="flex-1 min-w-0 truncate font-medium">{opt.label}</span>
                            {opt.sublabel && (
                                <span className="font-mono text-xs text-fg-muted truncate shrink-0">
                                    {opt.sublabel}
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
            <PopoverContent
                className={cn('w-[var(--radix-popover-trigger-width)] p-0', panelClassName)}
                align="start"
            >
                {list}
            </PopoverContent>
        </Popover>
    );
}
