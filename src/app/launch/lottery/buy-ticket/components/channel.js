'use client';

import { useState, useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { Megaphone } from 'lucide-react'

import useSalesChannel from '@/launch/hooks/contracts/SalesChannel'
import { shortAddress } from '@/launch/hooks/globalVars'

export default function Channel({ channel, setChannel }) {
    const t = useTranslations('Lottery.buyTicket.channel');

    const [channelData, setChannelData] = useState({});
    const { getChannelById } = useSalesChannel();

    const getChannel = async () => {
        let chn = (new URL(window.location.href)).searchParams.get('chn');
        if (!Number.isNaN(Number(chn)) && Number(chn) > 0) {
            chn = Number(chn);
            let [addr, name] = await getChannelById(chn);
            // 渠道存在性：addr 非零地址（status 字段已下线）
            if (addr && addr !== '0x0000000000000000000000000000000000000000') {
                setChannel(chn);
                setChannelData({ chn, addr, name });
            }
        }
    };

    useEffect(() => {
        getChannel();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    if (!(channel > 0 && channelData.addr)) return null;

    return (
        <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-bg-overlay border border-border-subtle">
            <Megaphone size={14} className="text-accent-cyan shrink-0" />
            <span className="text-xs text-fg-muted uppercase tracking-wider">{t('label')}</span>
            <span className="text-sm font-medium truncate">{channelData.name}</span>
            <span className="text-xs text-fg-muted font-mono">#{channelData.chn}</span>
            <span className="text-xs text-fg-muted font-mono ml-auto">{shortAddress(channelData.addr)}</span>
        </div>
    );
}
