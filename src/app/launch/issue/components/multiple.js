'use client';

import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/cn';

function Stepper({ label, value, setValue, min = 1, max = 100 }) {
    const dec = () => { if (value > min) setValue(value - 1) };
    const inc = () => { if (value < max) setValue(value + 1) };
    const onChange = (e) => {
        const p = Math.trunc(Number(e.target.value));
        if (p >= min && p <= max) setValue(p);
    };

    return (
        <div className="flex flex-col gap-1.5">
            <span className="text-xs uppercase tracking-wider text-fg-muted">{label}</span>
            <div className={cn(
                'flex items-stretch h-10 rounded-md',
                'border border-border-subtle bg-bg-overlay',
                'overflow-hidden'
            )}>
                <button
                    type="button"
                    onClick={dec}
                    disabled={value <= min}
                    aria-label={`Decrease ${label}`}
                    className={cn(
                        'h-full w-10 grid place-items-center text-fg-secondary',
                        'hover:bg-bg-overlay hover:text-fg disabled:opacity-40 disabled:cursor-not-allowed',
                        'border-r border-border-subtle'
                    )}
                >
                    <Minus size={14} />
                </button>
                <input
                    type="number"
                    min={min}
                    max={max}
                    step={1}
                    value={value}
                    onChange={onChange}
                    className="flex-1 min-w-0 bg-transparent text-center font-mono text-sm text-fg outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <button
                    type="button"
                    onClick={inc}
                    disabled={value >= max}
                    aria-label={`Increase ${label}`}
                    className={cn(
                        'h-full w-10 grid place-items-center text-fg-secondary',
                        'hover:bg-bg-overlay hover:text-fg disabled:opacity-40 disabled:cursor-not-allowed',
                        'border-l border-border-subtle'
                    )}
                >
                    <Plus size={14} />
                </button>
            </div>
        </div>
    );
}

export function Periods({ periods, setPeriods }) {
    return <Stepper label="Periods" value={periods} setValue={setPeriods} />;
}

export function Multiple({ multiple, setMultiple }) {
    return <Stepper label="Multiple" value={multiple} setValue={setMultiple} />;
}
