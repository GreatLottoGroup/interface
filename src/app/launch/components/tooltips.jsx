'use client';

import {
    Tooltip,
    TooltipTrigger,
    TooltipContent,
    TooltipProvider,
} from '@/components/ui/tooltip';

// Map MUI's `placement` prop to Radix `side` to keep the existing call-sites stable.
const placementToSide = {
    'top':    { side: 'top',    align: 'center' },
    'right':  { side: 'right',  align: 'center' },
    'bottom': { side: 'bottom', align: 'center' },
    'left':   { side: 'left',   align: 'center' },
    'top-start':    { side: 'top',    align: 'start' },
    'top-end':      { side: 'top',    align: 'end' },
    'bottom-start': { side: 'bottom', align: 'start' },
    'bottom-end':   { side: 'bottom', align: 'end' },
};

export default function Tooltips({ children, title, placement = 'right' }) {
    const { side, align } = placementToSide[placement] || placementToSide['right'];

    return (
        <TooltipProvider delayDuration={150}>
            <Tooltip>
                <TooltipTrigger asChild>{children}</TooltipTrigger>
                <TooltipContent side={side} align={align}>
                    {title}
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
}
