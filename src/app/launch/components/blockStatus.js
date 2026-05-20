'use client';

import { ArrowRightCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

// label, tone (filled = strong color; outline = bordered)
const STATUS_MAP = {
    drawn:         { label: 'Drawn',            tone: 'success', filled: true  },
    rolled:        { label: 'Rolled',           tone: 'success', filled: false },
    waitingDraw:   { label: 'Waiting for Draw', tone: 'primary', filled: false },
    drawSoon:      { label: 'Draw Soon',        tone: 'primary', filled: true  },
    waitingRollup: { label: 'Waiting for Rollup', tone: 'warning', filled: false },
};

const TONE = {
    success: {
        filled:  'bg-success text-bg-base border-success',
        outline: 'bg-success/10 text-success border-success/40',
    },
    primary: {
        filled:  'bg-accent-cyan text-bg-base border-accent-cyan',
        outline: 'bg-accent-cyan/10 text-accent-cyan border-accent-cyan/40',
    },
    warning: {
        filled:  'bg-warning text-bg-base border-warning',
        outline: 'bg-warning/10 text-warning border-warning/40',
    },
};

export const BlockStatus = ({ status, hasDetail, toggleDetailShow }) => {
    const meta = STATUS_MAP[status];
    if (!meta) return null;

    const palette = TONE[meta.tone];
    const skin = meta.filled ? palette.filled : palette.outline;

    return (
        <button
            type="button"
            onClick={toggleDetailShow}
            className={cn(
                'inline-flex items-center gap-1 px-2.5 py-1 rounded-full',
                'text-xs font-bold border transition-colors',
                skin,
                toggleDetailShow && 'cursor-pointer hover:brightness-110'
            )}
        >
            <span>{meta.label}</span>
            {hasDetail && (
                <ArrowRightCircle size={14} aria-hidden />
            )}
        </button>
    );
};

export default BlockStatus;
