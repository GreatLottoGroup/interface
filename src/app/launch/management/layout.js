'use client';

import Link from 'next/link';
import { useSelectedLayoutSegment } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/cn';

const subNav = [
    { name: 'benefit-vault', key: 'benefitVault' },
    { name: 'nft-svg',       key: 'nftSvg' },
    { name: 'entropy',       key: 'entropy' },
    { name: 'coin',          key: 'coin' },
    { name: 'channel',       key: 'channel' },
    { name: 'lottery',       key: 'lottery' },
    { name: 'scratchcard',   key: 'scratchcard' },
    { name: 'partner',       key: 'partner' },
    { name: 'admin-role',    key: 'adminRole' },
];

export default function ManagementLayout({ children }) {
    const segment = useSelectedLayoutSegment();
    const t = useTranslations('Management.nav');
    return (
        <div>
            <nav className="flex flex-wrap items-center gap-1 mb-4 pb-2 border-b border-border-subtle">
                <span className="text-[0.72rem] font-semibold uppercase tracking-[0.18em] text-fg-muted mr-3">Management</span>
                {subNav.map((item) => (
                    <Link key={item.name} href={`/launch/management/${item.name}`}
                        className={cn('px-3 py-1.5 rounded-md text-sm transition-all',
                            'text-fg-secondary hover:text-fg hover:bg-bg-overlay',
                            item.name === segment && 'text-fg bg-bg-overlay shadow-[inset_0_0_0_1px_var(--border-subtle)]')}>
                        {t(item.key)}
                    </Link>
                ))}
            </nav>
            {children}
        </div>
    );
}
