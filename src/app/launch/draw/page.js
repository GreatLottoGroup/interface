'use client';

import { useState, useContext } from 'react'
import { ListChecks, Sparkles, Layers } from 'lucide-react'

import useCurrentBlock from '@/launch/hooks/currentBlock'
import { IsMobileContext } from '@/hooks/mediaQueryContext'

import DrawTicket from './components/drawTicket'
import Rollup from './components/rollup'
import BlockList from './components/blockList'
import { cn } from '@/lib/cn'

const TABS = [
    { key: 'blocks', label: 'Block List', Icon: ListChecks },
    { key: 'draw',   label: 'Draw',       Icon: Sparkles   },
    { key: 'rollup', label: 'Rollup',     Icon: Layers     },
];

export default function Draw() {
    const { currentBlock, setCurrentBlock } = useCurrentBlock();
    const isMobile = useContext(IsMobileContext);
    const [tab, setTab] = useState('blocks');

    if (isMobile) {
        return (
            <div className="py-2">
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
                {tab === 'blocks' && <BlockList currentBlock={currentBlock} />}
                {tab === 'draw'   && <DrawTicket setCurrentBlock={setCurrentBlock} />}
                {tab === 'rollup' && <Rollup setCurrentBlock={setCurrentBlock} />}
            </div>
        );
    }

    return (
        <div className="py-2 flex flex-col gap-4">
            <BlockList currentBlock={currentBlock} />
            <DrawTicket setCurrentBlock={setCurrentBlock} />
            <Rollup setCurrentBlock={setCurrentBlock} />
        </div>
    );
}
