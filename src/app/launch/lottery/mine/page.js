'use client';

import { useContext, useState } from 'react'
import Link from 'next/link'
import { Ticket, Wallet, Trophy, Coins, Megaphone } from 'lucide-react'

import MyCoinBase from './components/myCoinBase'
import WrapEthCoin from './components/wrapEthCoin'
import Tickets from './components/tickets'
import MyDaoCoin from '@/launch/dao/components/myDao'
import MyInvestmentCoin from '@/launch/lottery/investment/components/myInvestment'
import MyChannelCoin from '@/launch/channel/components/myChannel'

import { IsMobileContext } from '@/hooks/mediaQueryContext';
import { cn } from '@/lib/cn'

const TABS = [
    { key: 'tickets',    label: 'My Tickets',    Icon: Ticket  },
    { key: 'coins',      label: 'My Coins',      Icon: Wallet  },
    { key: 'dao',        label: 'My DAO',        Icon: Trophy  },
    { key: 'investment', label: 'My Investment', Icon: Coins   },
    { key: 'channel',    label: 'My Channel',    Icon: Megaphone },
];

const linkCls = 'inline-flex items-center gap-1 text-xs text-accent-cyan hover:underline';

function CoinsContent() {
    return (
        <div className="flex flex-col gap-4">
            <MyCoinBase isEth={false} />
            <MyCoinBase isEth={true}>
                <WrapEthCoin />
            </MyCoinBase>
        </div>
    );
}

function DaoContent() {
    return (
        <MyDaoCoin>
            <Link href="/launch/dao" className={linkCls}>DAO View →</Link>
        </MyDaoCoin>
    );
}

function InvestmentContent() {
    return (
        <div className="flex flex-col gap-4">
            <MyInvestmentCoin isEth={false}>
                <Link href="/launch/investment" className={linkCls}>Investment View →</Link>
            </MyInvestmentCoin>
            <MyInvestmentCoin isEth={true}>
                <Link href="/launch/investment" className={linkCls}>Investment View →</Link>
            </MyInvestmentCoin>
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

                {tab === 'tickets'    && <Tickets />}
                {tab === 'coins'      && <CoinsContent />}
                {tab === 'dao'        && <DaoContent />}
                {tab === 'investment' && <InvestmentContent />}
                {tab === 'channel'    && <ChannelContent />}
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
                    <InvestmentContent />
                    <DaoContent />
                    <ChannelContent />
                </div>
            </div>
            <Tickets />
        </div>
    );
}
