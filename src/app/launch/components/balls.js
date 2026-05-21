'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';

const BALL_VARIANT = {
    red: {
        bg: 'bg-ball-red',
        ring: 'shadow-[0_4px_12px_rgba(201,24,74,0.4),inset_0_-3px_8px_rgba(0,0,0,0.3),inset_0_2px_6px_rgba(255,255,255,0.3)]',
    },
    blue: {
        bg: 'bg-ball-blue',
        ring: 'shadow-[0_4px_12px_rgba(58,134,255,0.4),inset_0_-3px_8px_rgba(0,0,0,0.3),inset_0_2px_6px_rgba(255,255,255,0.3)]',
    },
    brave: {
        bg: 'bg-gradient-to-br from-accent-violet to-[#7C3AED]',
        ring: 'shadow-[0_4px_12px_rgba(168,85,247,0.4),inset_0_-3px_8px_rgba(0,0,0,0.3),inset_0_2px_6px_rgba(255,255,255,0.3)]',
    },
};

export function Ball({ number, type = 'blue', isDraw }) {
    const variant = BALL_VARIANT[type] || BALL_VARIANT.blue;

    return (
        <span
            className={cn(
                'relative inline-flex items-center justify-center shrink-0 select-none',
                'h-7 w-7 min-h-7 min-w-7 aspect-square box-border',
                'rounded-full text-white font-mono font-bold text-xs leading-none',
                'm-1 align-middle',
                variant.bg,
                variant.ring
            )}
        >
            {number}
            {isDraw && (
                <span
                    className={cn(
                        'absolute -top-1 -right-1',
                        'h-3.5 w-3.5 rounded-full aspect-square',
                        'bg-success text-bg-base inline-flex items-center justify-center',
                        'ring-2 ring-bg-base'
                    )}
                    aria-label="winning number"
                >
                    <Check size={10} strokeWidth={3} />
                </span>
            )}
        </span>
    );
}

const renderList = (numberList, type) => {
    if (!numberList || numberList.length === 0) return null;
    return numberList.map((num, i) => (
        <Ball number={num} key={i} type={type} isDraw={false} />
    ));
};

export function BlueBalls({ numberList })  { return renderList(numberList, 'blue'); }
export function RedBalls({ numberList })   { return renderList(numberList, 'red'); }
export function BraveBalls({ numberList }) { return renderList(numberList, 'brave'); }

export function GroupBalls({ numberLists }) {
    return (
        <>
            <BraveBalls numberList={numberLists[0]} />
            <BlueBalls  numberList={numberLists[1]} />
            <RedBalls   numberList={numberLists[2]} />
        </>
    );
}

export function DrawGroupBalls({ drawNumbers }) {
    return (
        <>
            <BraveBalls numberList={drawNumbers.slice(0, 6)} />
            <RedBalls   numberList={drawNumbers.slice(6)} />
        </>
    );
}
