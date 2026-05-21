'use client';

import { useState, useEffect, useRef } from 'react'
import { useAccount } from 'wagmi'

import useSalesChannel from '@/launch/hooks/contracts/SalesChannel'
import Card from '@/launch/components/card'
import WriteBtn from '@/launch/components/writeBtn'
import Metric, { MetricList } from '@/launch/components/metric'
import { cn } from '@/lib/cn'

const inputCls = cn(
    'h-10 px-3 rounded-md text-sm font-mono min-w-0',
    'border border-border-subtle bg-bg-overlay text-fg',
    'placeholder:text-fg-muted',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan'
);

export default function MyChannel() {

    const { address: accountAddress } = useAccount();

    const [channelData, setChannelData] = useState({});
    const channelNameEl = useRef(null);

    const {
        getChannelByAddr, statusEl,
        registerChannel, changeChannelName,
        isLoading, isPending,
    } = useSalesChannel();

    const refreshMyChannel = async () => {
        const [status, chnId, name] = await getChannelByAddr();
        if (chnId > 0) {
            setChannelData({ chnId, status, name });
        } else {
            setChannelData({});
        }
    };

    const registerChannelExecute = async () => {
        const name = channelNameEl.current?.value;
        if (!name) return false;
        const tx = await registerChannel(name);
        if (tx) {
            channelNameEl.current.value = '';
            await refreshMyChannel();
        }
    };

    const changeChannelNameExecute = async () => {
        const name = channelNameEl.current?.value;
        if (!name) return false;
        const tx = await changeChannelName(name);
        if (tx) {
            channelNameEl.current.value = '';
            await refreshMyChannel();
        }
    };

    useEffect(() => {
        refreshMyChannel();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountAddress]);

    const isRegistered  = !!channelData?.chnId;
    const showForm      = isRegistered ? channelData?.status : true;

    return (
        <Card title="My Sales Channel" reload={refreshMyChannel}>
            <div className="flex flex-col gap-4">
                {isRegistered && (
                    <MetricList>
                        <Metric label="Channel Id">
                            <span className="font-mono text-sm">{channelData.chnId.toString()}</span>
                        </Metric>
                        <Metric label="Channel Name">
                            <span className="text-sm">{channelData.name}</span>
                        </Metric>
                        <Metric label="Status">{statusEl(channelData.status)}</Metric>
                    </MetricList>
                )}

                {showForm && (
                    <div className="flex flex-col gap-2">
                        <span className="text-xs uppercase tracking-wider text-fg-muted">
                            {isRegistered ? 'Change channel name' : 'Register a new channel'}
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-2">
                            <input
                                ref={channelNameEl}
                                type="text"
                                placeholder="Channel name"
                                className={inputCls}
                            />
                            <WriteBtn
                                action={isRegistered ? changeChannelNameExecute : registerChannelExecute}
                                isLoading={isLoading || isPending}
                                variant="primary"
                                size="md"
                                className="w-full sm:w-auto whitespace-nowrap"
                            >
                                {isRegistered ? 'Change Name' : 'Register My Channel'}
                            </WriteBtn>
                        </div>
                    </div>
                )}
            </div>
        </Card>
    );
}
