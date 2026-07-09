'use client';

import Link from 'next/link';
import { useSelectedLayoutSegment } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';
import InvestmentBadge from '@/launch/components/investmentBadge';

const subNav = [
    { key: 'buyCard',     name: 'buy-card',     href: '/launch/scratchcard/buy-card' },
    { key: 'myCards',     name: 'my-cards',     href: '/launch/scratchcard/my-cards' },
    { key: 'myTickets',   name: 'my-tickets',   href: '/launch/scratchcard/my-tickets' },
    { key: 'mintCard',    name: 'mint-card',    href: '/launch/scratchcard/mint-card', mobileHidden: true, investment: true },
    { key: 'manageCards', name: 'manage-cards', href: '/launch/scratchcard/manage-cards', mobileHidden: true, investment: true },
];

export default function ScratchCardLayout({ children }) {
    const t = useTranslations('Nav');
    const segment = useSelectedLayoutSegment();

    return (
        <div>
            <nav className="flex flex-wrap items-center gap-1 mb-4 pb-2 border-b border-border-subtle">
                <span className="text-[0.72rem] font-semibold uppercase tracking-[0.18em] text-fg-muted mr-3">
                    {t('scratchcard')}
                </span>
                {subNav.map((item) => (
                    <Link
                        key={item.name}
                        href={item.href}
                        className={cn(
                            'px-3 py-1.5 rounded-md text-sm transition-all',
                            'text-fg-secondary hover:text-fg hover:bg-bg-overlay',
                            item.mobileHidden && 'hidden md:inline-flex',
                            item.name === segment &&
                                'text-fg bg-bg-overlay shadow-[inset_0_0_0_1px_var(--border-subtle)]'
                        )}
                    >
                        <span className="inline-flex items-center gap-1.5">
                            {item.investment && <InvestmentBadge />}
                            {t(item.key)}
                        </span>
                    </Link>
                ))}
            </nav>
            {children}
        </div>
    );
}
