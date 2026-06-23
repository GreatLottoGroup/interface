'use client';

import { useState, useEffect } from 'react'
import { useAccount } from 'wagmi'

import useSalesChannel from '@/launch/hooks/contracts/SalesChannel'

import Card from '@/launch/components/card'
import { address } from '@/launch/components/coinShow'
import { cn } from '@/lib/cn'

const PAGE_SIZE = 20; // 合约 MAX_CHANNEL_PAGE 上限

export default function ChannelList() {

    const { address: accountAddress } = useAccount();

    const [channelList, setChannelList] = useState([]);

    const {
        getChannelCount, getChannelsPaged,
    } = useSalesChannel();

    const refreshChannelList = async () => {
        const count = Number(await getChannelCount());
        const list = [];
        // 分页遍历（单页最大 20），拼出完整列表
        for (let start = 1; start <= count; start += PAGE_SIZE) {
            const page = await getChannelsPaged(start, PAGE_SIZE);
            for (const c of page) {
                list.push({ id: c.id, address: c.chn, name: c.name });
            }
        }
        setChannelList(list);
    };

    useEffect(() => {
        refreshChannelList();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountAddress]);

    return (
        <Card title="Sales Channel List" reload={refreshChannelList}>
            <div className="overflow-x-auto -mx-1">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-border-subtle">
                            <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">Id</th>
                            <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">Name</th>
                            <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">Address</th>
                        </tr>
                    </thead>
                    <tbody>
                        {channelList.length === 0 && (
                            <tr>
                                <td colSpan={3} className="px-2 py-4 text-center text-fg-muted">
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
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </Card>
    );
}
