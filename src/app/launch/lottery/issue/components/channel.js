'use client';

import { useState, useEffect } from 'react'
import { Megaphone } from 'lucide-react'

import useSalesChannel from '@/launch/hooks/contracts/SalesChannel'
import { shortAddress } from '@/launch/hooks/globalVars'

export default function Channel({ channel, setChannel }) {

    const [channelData, setChannelData] = useState({});
    const { getChannelById, statusEl } = useSalesChannel();

    const getChannel = async () => {
        let chn = (new URL(window.location.href)).searchParams.get('chn');
        if (Number(chn) != NaN && Number(chn) > 0) {
            chn = Number(chn);
            let [status, addr, name] = await getChannelById(chn);
            if (status) {
                setChannel(chn);
                setChannelData({ chn, status, addr, name });
            }
        }
    };

    useEffect(() => {
        getChannel();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    if (!(channel > 0 && channelData.status)) return null;

    return (
        <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-bg-overlay border border-border-subtle">
            <Megaphone size={14} className="text-accent-cyan shrink-0" />
            <span className="text-xs text-fg-muted uppercase tracking-wider">Channel</span>
            <span className="text-sm font-medium truncate">{channelData.name}</span>
            <span className="text-xs text-fg-muted font-mono">#{channelData.chn}</span>
            <span className="text-xs text-fg-muted font-mono ml-auto">{shortAddress(channelData.addr)}</span>
            {statusEl(true)}
        </div>
    );
}
