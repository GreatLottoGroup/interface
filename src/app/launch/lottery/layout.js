'use client';

import Link from 'next/link';
import { useSelectedLayoutSegment } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';
import InvestmentBadge from '@/launch/components/investmentBadge';
import useHydratedIsConnected from '@/launch/hooks/useHydratedIsConnected';

// `public: true` → visible without a connected wallet. The rest (my-tickets / open-position)
// need an account, so they're hidden until connected — a visitor only sees Buy Ticket.
const subNav = [
    { key: 'buyTicket',    name: 'buy-ticket',    href: '/launch/lottery/buy-ticket', public: true },
    { key: 'myTickets',    name: 'my-tickets',    href: '/launch/lottery/my-tickets' },
    { key: 'openPosition', name: 'open-position', href: '/launch/lottery/open-position', mobileHidden: true, investment: true },
];

export default function LotteryLayout({ children }) {
    const t = useTranslations('Nav');
    const segment = useSelectedLayoutSegment();
    // Hydration-safe (mounted-gated): raw isConnected would flip the item list between the
    // server render (disconnected) and the client's first paint (reconnected from storage).
    const isConnected = useHydratedIsConnected();
    const items = isConnected ? subNav : subNav.filter((item) => item.public);

    return (
        <div>
            <nav className="flex flex-wrap items-center gap-1 mb-4 pb-2 border-b border-border-subtle">
                <span className="text-[0.72rem] font-semibold uppercase tracking-[0.18em] text-fg-muted mr-3">
                    {t('lottery')}
                </span>
                {items.map((item) => (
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
