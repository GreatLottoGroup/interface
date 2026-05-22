'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/cn';

/** Derive Active / Paused / Stopped from card flags. */
export function getCardStatus(card) {
    if (!card) return 'unknown';
    if (card.isStopped) return 'stopped';
    if (card.isPaused) return 'paused';
    return 'active';
}

const STATUS_STYLES = {
    active:  'bg-success/15 text-success border-success/30',
    paused:  'bg-warning/15 text-warning border-warning/30',
    stopped: 'bg-fg-muted/15 text-fg-muted border-fg-muted/30',
    unknown: 'bg-fg-muted/15 text-fg-muted border-fg-muted/30',
};

export default function CardStatusBadge({ card, status: statusProp, className }) {
    const t = useTranslations('ScratchCard.common');
    const status = statusProp ?? getCardStatus(card);
    const label = status === 'unknown' ? '—' : t(status);
    return (
        <span className={cn(
            'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border',
            'text-[0.7rem] font-mono uppercase tracking-wider',
            STATUS_STYLES[status],
            className,
        )}>
            <span className={cn('h-1.5 w-1.5 rounded-full',
                status === 'active' && 'bg-success animate-pulse',
                status === 'paused' && 'bg-warning',
                status === 'stopped' && 'bg-fg-muted',
            )} />
            {label}
        </span>
    );
}
