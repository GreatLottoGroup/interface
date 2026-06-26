'use client';

import { useContext, useState } from 'react'
import { Ticket, Wallet, Megaphone } from 'lucide-react'

import MyCoinBase from './components/myCoinBase'
import Tickets from './components/tickets'
import MyChannelCoin from '@/launch/channel/components/myChannel'

import { IsMobileContext } from '@/hooks/mediaQueryContext';
import { cn } from '@/lib/cn'

// 阶段 D（vault）/ F（仓位 NFT）重建 My Investment 标签；DAO 机制移除后 My DAO 标签彻底删除。
const TABS = [
    { key: 'tickets', label: 'My Tickets', Icon: Ticket   },
    { key: 'coins',   label: 'My Coins',   Icon: Wallet   },
    { key: 'channel', label: 'My Channel', Icon: Megaphone },
];

function CoinsContent() {
    // Single-track GLC — ETH/GLETH wrap track removed.
    return (
        <div className="flex flex-col gap-4">
            <MyCoinBase />
        </div>
    );
}

function ChannelContent() {
    return <MyChannelCoin />;
}

export default function Mine() {
    const isMobile = useContext(IsMobileContext);
    const [tab, setTab] = useState('tickets');

    if (isMobile) {
        return (
            <div className="py-2">
                {/* Scrollable mobile tabs */}
                <div className="-mx-4 mb-4 overflow-x-auto">
                    <div className="px-4 inline-flex items-center gap-1 min-w-max">
                        {TABS.map(({ key, label, Icon }) => {
                            const active = tab === key;
                            return (
                                <button
                                    key={key}
                                    type="button"
                                    onClick={() => setTab(key)}
                                    className={cn(
                                        'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-sm whitespace-nowrap transition-all',
                                        active
                                            ? 'text-fg bg-bg-overlay shadow-[inset_0_0_0_1px_var(--border-subtle)]'
                                            : 'text-fg-secondary hover:text-fg hover:bg-bg-overlay'
                                    )}
                                >
                                    <Icon size={14} />
                                    <span>{label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {tab === 'tickets' && <Tickets />}
                {tab === 'coins'   && <CoinsContent />}
                {tab === 'channel' && <ChannelContent />}
            </div>
        );
    }

    return (
        <div className="py-2 flex flex-col gap-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div>
                    <CoinsContent />
                </div>
                <div className="flex flex-col gap-4">
                    <ChannelContent />
                </div>
            </div>
            <Tickets />
        </div>
    );
}
