'use client';

import { useState, useEffect, useRef } from 'react'
import { useAccount } from 'wagmi'

import useSalesChannel from '@/launch/hooks/contracts/SalesChannel'
import Card from '@/launch/components/card'
import WriteBtn from '@/launch/components/writeBtn'
import Metric, { MetricList } from '@/launch/components/metric'
import { GreatCoinDecimals, formatAmount } from '@/launch/hooks/globalVars'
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
        getChannelByAddr,
        registerChannel, changeChannelName,
        withdraw, pendingOf, accruedOf, withdrawnOf,
        isLoading, isPending,
    } = useSalesChannel();

    const refreshMyChannel = async () => {
        const [chnId, name] = await getChannelByAddr();
        if (chnId > 0) {
            const [pending, accrued, withdrawn] = await Promise.all([
                pendingOf(chnId), accruedOf(chnId), withdrawnOf(chnId),
            ]);
            setChannelData({ chnId, name, pending, accrued, withdrawn });
        } else {
            setChannelData({});
        }
    };

    const withdrawExecute = async () => {
        const tx = await withdraw();
        if (tx) {
            await refreshMyChannel();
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
    const hasPending    = isRegistered && channelData?.pending > 0n;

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
                        <Metric label="Pending Earnings">
                            <span className="font-mono text-sm">{formatAmount(channelData.pending, GreatCoinDecimals)}</span>
                        </Metric>
                        <Metric label="Total Earned">
                            <span className="font-mono text-sm">{formatAmount(channelData.accrued, GreatCoinDecimals)}</span>
                        </Metric>
                        <Metric label="Total Withdrawn">
                            <span className="font-mono text-sm">{formatAmount(channelData.withdrawn, GreatCoinDecimals)}</span>
                        </Metric>
                    </MetricList>
                )}

                {isRegistered && (
                    <WriteBtn
                        action={withdrawExecute}
                        isLoading={isLoading || isPending}
                        disabled={!hasPending}
                        variant="primary"
                        size="md"
                        className="w-full whitespace-nowrap"
                    >
                        Withdraw Earnings
                    </WriteBtn>
                )}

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
            </div>
        </Card>
    );
}
