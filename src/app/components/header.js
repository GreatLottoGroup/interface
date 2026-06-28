'use client';

import Link from 'next/link'
import { useSelectedLayoutSegment } from 'next/navigation';

import BrandLogo from './brandLogo'
import Setting from './setting'
import { cn } from '@/lib/cn'

export default function Header({ children, navList }) {

    let segment = useSelectedLayoutSegment()
    if (!segment) {
        segment = navList[0].name;
    }

    return (
        <header
            className={cn(
                'sticky top-0 z-30',
                'backdrop-blur-md bg-[rgba(10,14,26,0.6)]',
                'border-b border-border-subtle',
                'mb-4'
            )}
        >
            <div className="mx-auto max-w-7xl px-4 md:px-8 h-14 md:h-16 flex items-center gap-3 md:gap-4">
                <Link href="/" className="flex items-center gap-2.5 shrink-0">
                    <BrandLogo size={32} />
                    <span className="text-base md:text-lg font-bold tracking-wide whitespace-nowrap">
                        Great&nbsp;
                        <b className="bg-linear-to-r from-accent-cyan via-accent-violet to-accent-pink bg-clip-text text-transparent">Lotto</b>
                    </span>
                </Link>

                <nav className="hidden md:flex flex-1 items-center gap-1 ml-4">
                    {navList.map((item) => (
                        <Link
                            key={item.name}
                            href={item.href}
                            className={cn(
                                'px-3.5 py-2 rounded-md text-sm transition-all',
                                'text-fg-secondary hover:text-fg hover:bg-bg-overlay',
                                item.name === segment &&
                                    'text-fg bg-bg-overlay shadow-[inset_0_0_0_1px_var(--border-subtle)]'
                            )}
                        >
                            {item.title}
                        </Link>
                    ))}
                </nav>

                <div className="flex items-center gap-2 md:gap-3 ml-auto md:ml-0 shrink-0">
                    {children}
                    <Setting />
                </div>
            </div>
        </header>
    )
}
