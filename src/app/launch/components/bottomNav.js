'use client';

import { useContext, useEffect, useRef } from 'react'
import { useSelectedLayoutSegment } from 'next/navigation';
import Link from 'next/link'

import { Ticket, Sparkles, Coins, Users, Megaphone } from 'lucide-react'

import { IsMobileContext } from '@/hooks/mediaQueryContext';
import { SetBottomSpaceContext } from '@/hooks/bottomSpaceContext';
import { BottomNavHeight } from '@/launch/hooks/globalVars'
import { cn } from '@/lib/cn'

// 移动端底部导航：跨产品 5 项快捷入口。`name` 对应 /launch 一级段，用于高亮。
const navList = [
    { title: 'Lottery',     name: 'lottery',     href: '/launch/lottery/issue',       Icon: Ticket },
    { title: 'ScratchCard', name: 'scratchcard', href: '/launch/scratchcard/explore', Icon: Sparkles },
    { title: 'Balance',     name: 'balance',     href: '/launch/balance',             Icon: Coins },
    { title: 'DAO',         name: 'dao',         href: '/launch/dao',                 Icon: Users },
    { title: 'Channel',     name: 'channel',     href: '/launch/channel',             Icon: Megaphone },
];

export default function BottomNav() {

    const isMobile = useContext(IsMobileContext);
    const setBottomSpace = useContext(SetBottomSpaceContext);
    const navRef = useRef(null);

    let segment = useSelectedLayoutSegment()
    if (!segment) {
        segment = navList[0].name;
    }

    useEffect(() => {
        if (isMobile && navRef.current) {
            setBottomSpace(navRef.current.offsetHeight);
        } else {
            setBottomSpace(0);
        }
    }, [isMobile, setBottomSpace]);

    if (!isMobile) return null;

    return (
        <nav
            ref={navRef}
            className={cn(
                'fixed bottom-0 inset-x-0 z-40',
                'bg-[rgba(10,14,26,0.85)] backdrop-blur-xl',
                'border-t border-border-subtle',
                'flex justify-around',
                'px-2 pt-2'
            )}
            style={{
                paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom))',
                minHeight: BottomNavHeight + 'px',
            }}
        >
            {navList.map(({ name, href, title, Icon }) => {
                const active = name === segment;
                return (
                    <Link
                        key={name}
                        href={href}
                        className={cn(
                            'relative flex-1 flex flex-col items-center gap-0.5',
                            'py-1.5 transition-colors',
                            active ? 'text-accent-cyan' : 'text-fg-muted hover:text-fg-secondary'
                        )}
                    >
                        {active && (
                            <span
                                aria-hidden
                                className={cn(
                                    'absolute top-0 left-1/2 -translate-x-1/2',
                                    'h-0.5 w-6 rounded-b',
                                    'bg-accent-cyan shadow-[0_0_8px_var(--accent-cyan)]'
                                )}
                            />
                        )}
                        <Icon size={22} strokeWidth={active ? 2.2 : 1.8} />
                        <span className="text-[0.68rem] leading-none">{title}</span>
                    </Link>
                );
            })}
        </nav>
    )
}
