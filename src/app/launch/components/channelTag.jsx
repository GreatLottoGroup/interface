'use client';

import { Megaphone } from 'lucide-react';

import { cn } from '@/lib/cn';

/**
 * De-emphasized sales-channel tag for buy pages. Renders NOTHING unless a channel is
 * attributed (channelId > 0n), so organic traffic sees zero chrome. What it shows IS
 * the channel the purchase will attribute to — display ↔ attribution parity is the
 * point (a tag showing channel A while the tx credits B/0 would be the bug this guards).
 *
 * @param {{ channelId: bigint, channelData: ({id:(number|bigint), addr:string, name:string}|null), className?: string }} props
 */
export default function ChannelTag({ channelId, channelData, className }) {
    if (!(channelId > 0n) || !channelData) return null;
    const id = String(channelData.id);
    const label = `${channelData.name} #${id}`;
    return (
        <span
            data-testid="channel-tag"
            className={cn('inline-flex items-center gap-1 text-xs text-fg-muted', className)}
            title={label}
            aria-label={label}
        >
            <Megaphone size={12} className="shrink-0" aria-hidden="true" />
            <span className="truncate max-w-[8rem]">{channelData.name}</span>
            <span className="font-mono">#{id}</span>
        </span>
    );
}
