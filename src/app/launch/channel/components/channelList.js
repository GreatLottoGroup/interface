'use client';

import { useState, useEffect } from 'react'
import { useAccount } from 'wagmi'

import { isOwner } from '@/launch/hooks/globalVars'
import useSalesChannel from '@/launch/hooks/contracts/SalesChannel'

import Card from '@/launch/components/card'
import WriteBtn from '@/launch/components/writeBtn'
import { address } from '@/launch/components/coinShow'
import { cn } from '@/lib/cn'

export default function ChannelList({ hasActions }) {

    const { address: accountAddress } = useAccount();

    const [channelList, setChannelList] = useState([]);

    const {
        getChannelById, statusEl, getChannelCount,
        disableChannel, enableChannel,
        isLoading, isPending,
    } = useSalesChannel();

    const refreshChannelList = async () => {
        const count = Number(await getChannelCount());
        const list = [];
        if (count > 0) {
            for (let i = 1; i <= count; i++) {
                const [status, addr, name] = await getChannelById(i);
                if (addr) list.push({ id: i, address: addr, name, status });
            }
        }
        setChannelList(list);
    };

    const disableChannelExecute = async (id) => {
        if (id > 0 && isOwner(accountAddress)) {
            const tx = await disableChannel(id);
            if (tx) await refreshChannelList();
        }
    };

    const enableChannelExecute = async (id) => {
        if (id > 0 && isOwner(accountAddress)) {
            const tx = await enableChannel(id);
            if (tx) await refreshChannelList();
        }
    };

    useEffect(() => {
        refreshChannelList();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountAddress]);

    const showActions = hasActions && isOwner(accountAddress);

    return (
        <Card title="Sales Channel List" reload={refreshChannelList}>
            <div className="overflow-x-auto -mx-1">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-border-subtle">
                            <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">Id</th>
                            <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">Name</th>
                            <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">Address</th>
                            <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">Status</th>
                            {showActions && (
                                <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">Action</th>
                            )}
                        </tr>
                    </thead>
                    <tbody>
                        {channelList.length === 0 && (
                            <tr>
                                <td colSpan={showActions ? 5 : 4} className="px-2 py-4 text-center text-fg-muted">
                                    No channels yet
                                </td>
                            </tr>
                        )}
                        {channelList.map((item) => (
                            <tr
                                key={item.id}
                                className={cn('border-b border-white/[0.04] last:border-b-0 hover:bg-bg-overlay')}
                            >
                                <td className="px-2 py-2 font-mono">{item.id.toString()}</td>
                                <td className="px-2 py-2">{item.name}</td>
                                <td className="px-2 py-2">{address(item.address)}</td>
                                <td className="px-2 py-2">{statusEl(item.status)}</td>
                                {showActions && (
                                    <td className="px-2 py-2">
                                        {item.status ? (
                                            <WriteBtn
                                                action={() => disableChannelExecute(item.id)}
                                                isLoading={isLoading || isPending}
                                                variant="danger"
                                                size="sm"
                                            >
                                                Disable
                                            </WriteBtn>
                                        ) : (
                                            <WriteBtn
                                                action={() => enableChannelExecute(item.id)}
                                                isLoading={isLoading || isPending}
                                                variant="primary"
                                                size="sm"
                                            >
                                                Enable
                                            </WriteBtn>
                                        )}
                                    </td>
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </Card>
    );
}
