'use client';

import { useContext } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Twitter, Instagram, Facebook, ExternalLink } from 'lucide-react'

import BrandLogo from '@/components/brandLogo'
import { IsMobileContext } from '@/hooks/mediaQueryContext';
import { BottomSpaceContext } from '@/hooks/bottomSpaceContext';
import { cn } from '@/lib/cn'

// 三仓 GitHub 仓库首页（README 下方即白皮书）。
const repoItems = [
    { key: 'repoInfra',   href: 'https://github.com/GreatLottoGroup/infrastructure' },
    { key: 'repoLottery', href: 'https://github.com/GreatLottoGroup/GreatLottoCore' },
    { key: 'repoScratch', href: 'https://github.com/GreatLottoGroup/ScratchCard' },
];

const socials = [
    { Icon: Twitter,   href: '#', label: 'Twitter' },
    { Icon: Instagram, href: '#', label: 'Instagram' },
    { Icon: Facebook,  href: '#', label: 'Facebook' },
];

export default function Footer() {
    const t = useTranslations('Footer');
    const isMobile = useContext(IsMobileContext);
    const bottomSpace = useContext(BottomSpaceContext);

    if (isMobile) {
        return <div aria-hidden style={{ height: bottomSpace + 'px' }} />;
    }

    return (
        <footer
            className={cn(
                'mt-12 border-t border-border-subtle',
                'py-6 px-4 sm:px-8',
                'flex flex-wrap items-center justify-between gap-4'
            )}
        >
            <div className="flex items-center gap-3 text-fg-secondary text-sm">
                <BrandLogo size={28} className="opacity-70" />
                <span>{t('copyright')}</span>
            </div>

            <nav className="hidden md:flex items-center gap-5 text-sm text-fg-secondary">
                <Link href="/" className="hover:text-fg transition-colors">{t('home')}</Link>
                <span className="text-fg-muted text-xs uppercase tracking-[0.16em]">{t('githubLabel')}</span>
                {repoItems.map((item) => (
                    <a
                        key={item.key}
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 hover:text-fg transition-colors"
                    >
                        {t(item.key)}
                        <ExternalLink size={12} />
                    </a>
                ))}
            </nav>

            <div className="flex items-center gap-2">
                {socials.map(({ Icon, href, label }) => (
                    <a
                        key={label}
                        href={href}
                        aria-label={label}
                        className={cn(
                            'h-9 w-9 grid place-items-center rounded-md',
                            'text-fg-secondary hover:text-fg hover:bg-bg-overlay transition-colors'
                        )}
                    >
                        <Icon size={18} />
                    </a>
                ))}
            </div>
        </footer>
    )
}
