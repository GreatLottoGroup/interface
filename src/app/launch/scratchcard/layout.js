'use client';

import Link from 'next/link';
import { useSelectedLayoutSegment } from 'next/navigation';
import { cn } from '@/lib/cn';

const subNav = [
    { title: 'Explore', name: 'explore', href: '/launch/scratchcard/explore' },
    { title: 'Issue',   name: 'issue',   href: '/launch/scratchcard/issue' },
    { title: 'Manage',  name: 'manage',  href: '/launch/scratchcard/manage' },
    { title: 'Mine',    name: 'mine',    href: '/launch/scratchcard/mine' },
];

export default function ScratchCardLayout({ children }) {
    const segment = useSelectedLayoutSegment();

    return (
        <div>
            <nav className="flex flex-wrap items-center gap-1 mb-4 pb-2 border-b border-border-subtle">
                <span className="text-[0.72rem] font-semibold uppercase tracking-[0.18em] text-fg-muted mr-3">
                    ScratchCard
                </span>
                {subNav.map((item) => (
                    <Link
                        key={item.name}
                        href={item.href}
                        className={cn(
                            'px-3 py-1.5 rounded-md text-sm transition-all',
                            'text-fg-secondary hover:text-fg hover:bg-bg-overlay',
                            item.name === segment &&
                                'text-fg bg-bg-overlay shadow-[inset_0_0_0_1px_var(--border-subtle)]'
                        )}
                    >
                        {item.title}
                    </Link>
                ))}
            </nav>
            {children}
        </div>
    );
}
