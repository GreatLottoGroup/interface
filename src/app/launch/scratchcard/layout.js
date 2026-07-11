'use client';

import Link from 'next/link';
import { useSelectedLayoutSegment } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';
import InvestmentBadge from '@/launch/components/investmentBadge';
import useHydratedIsConnected from '@/launch/hooks/useHydratedIsConnected';

// my-tickets 已并入 my-cards 的 Drawn filter（openspec: scratchcard-draw-reveal-redesign）；
// 旧 /scratchcard/my-tickets 保留为客户端重定向 stub，不再作为子导航入口。
// `public: true` → 未连接钱包也可见；其余（my-cards / mint-card / manage-cards）需账户，未连接时隐藏。
const subNav = [
    { key: 'buyCard',     name: 'buy-card',     href: '/launch/scratchcard/buy-card', public: true },
    { key: 'myCards',     name: 'my-cards',     href: '/launch/scratchcard/my-cards' },
    { key: 'mintCard',    name: 'mint-card',    href: '/launch/scratchcard/mint-card', mobileHidden: true, investment: true },
    { key: 'manageCards', name: 'manage-cards', href: '/launch/scratchcard/manage-cards', mobileHidden: true, investment: true },
];

export default function ScratchCardLayout({ children }) {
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
                    {t('scratchcard')}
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
