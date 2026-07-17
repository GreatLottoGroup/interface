'use client';

import { useTranslations } from 'next-intl';

/**
 * The `whitepaper` page (kind:'links'): one page listing the three repo
 * whitepapers as external GitHub links, locale-aware (_ZH.md / _EN.md).
 */
export default function WhitepaperLinks({ links, dl }) {
    const t = useTranslations('Docs');
    return (
        <div className="space-y-4">
            <p className="text-fg-secondary">{t('whitepaperIntro')}</p>
            <ul className="grid gap-3">
                {links.map((lk) => {
                    const url = dl === 'zh' ? lk.urlZh : lk.urlEn;
                    return (
                        <li key={url}>
                            <a
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-lg border border-border-subtle bg-bg-overlay hover:border-accent-cyan hover:shadow-glowCyan transition-all"
                            >
                                <span className="text-fg font-medium">{lk.label[dl]}</span>
                                <span className="text-fg-muted text-sm whitespace-nowrap">GitHub&nbsp;↗</span>
                            </a>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
