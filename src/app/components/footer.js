'use client';

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { ExternalLink } from 'lucide-react'

import BrandLogo from '@/components/brandLogo'
import { cn } from '@/lib/cn'

// 三仓 GitHub 仓库首页（README 下方即白皮书）。
const repoItems = [
    { key: 'repoInfra',   href: 'https://github.com/GreatLottoGroup/infrastructure' },
    { key: 'repoLottery', href: 'https://github.com/GreatLottoGroup/GreatLottoCore' },
    { key: 'repoScratch', href: 'https://github.com/GreatLottoGroup/ScratchCard' },
];

// 图标为 public/social/*.svg，经 CSS mask + bg-current 渲染，以跟随文本色（hover 变色）。
// TODO: href 待填真实社交主页地址。
const socials = [
    { src: '/social/x.svg',        href: '#', label: 'X' },
    { src: '/social/discord.svg',  href: '#', label: 'Discord' },
    { src: '/social/telegram.svg', href: '#', label: 'Telegram' },
];

export default function Footer() {
    const t = useTranslations('Footer');
    const tl = useTranslations('Landing');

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
                <Link href="/docs" className="hover:text-fg transition-colors">{tl('nav.docs')}</Link>
                <Link href="/docs/whitepaper" className="hover:text-fg transition-colors">{tl('footerCta.whitepaper')}</Link>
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
                {socials.map(({ src, href, label }) => (
                    <a
                        key={label}
                        href={href}
                        aria-label={label}
                        className={cn(
                            'h-9 w-9 grid place-items-center rounded-md',
                            'text-fg-secondary hover:text-fg hover:bg-bg-overlay transition-colors'
                        )}
                    >
                        <span
                            aria-hidden="true"
                            className="h-4.5 w-4.5 bg-current"
                            style={{
                                maskImage: `url(${src})`,
                                WebkitMaskImage: `url(${src})`,
                                maskRepeat: 'no-repeat',
                                WebkitMaskRepeat: 'no-repeat',
                                maskPosition: 'center',
                                WebkitMaskPosition: 'center',
                                maskSize: 'contain',
                                WebkitMaskSize: 'contain',
                            }}
                        />
                    </a>
                ))}
            </div>
        </footer>
    )
}
