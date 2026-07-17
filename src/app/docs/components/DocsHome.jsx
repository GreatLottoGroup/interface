'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import { nav } from '@/docs/_generated/content';
import { docLocaleOf } from '@/docs/lib/docLocale';

/** /docs overview: welcome + a card per top-level group listing its pages. */
export default function DocsHome() {
    const t = useTranslations('Docs');
    const dl = docLocaleOf(useLocale());

    return (
        <div>
            <header className="mb-8 pb-5 border-b border-border-subtle">
                <h1 className="text-2xl md:text-3xl font-bold text-fg">{t('home.title')}</h1>
                <p className="mt-2 text-fg-secondary max-w-2xl">{t('home.body')}</p>
            </header>

            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {nav.map((group) => (
                    <section
                        key={group.group}
                        className="rounded-xl border border-border-subtle bg-bg-elevated p-5"
                    >
                        <h2 className="mb-3 text-sm font-semibold uppercase tracking-[0.12em] text-fg-muted">
                            {group.title[dl]}
                        </h2>

                        {(group.sections ?? []).map((section) => (
                            <div key={section.key} className="mb-3">
                                <h3 className="mb-1 text-[0.8rem] font-medium text-fg-secondary/80">
                                    {section.title[dl]}
                                </h3>
                                <ul className="space-y-1.5 ml-1 pl-2 border-l border-border-subtle">
                                    {section.items.map((item) => (
                                        <li key={item.slug}>
                                            <Link href={`/docs/${item.slug}`} className="text-fg-secondary hover:text-accent-cyan transition-colors">
                                                {item.title[dl]}
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        ))}

                        {group.items?.length ? (
                            <ul className="space-y-1.5">
                                {group.items.map((item) => (
                                    <li key={item.slug}>
                                        <Link href={`/docs/${item.slug}`} className="text-fg-secondary hover:text-accent-cyan transition-colors">
                                            {item.title[dl]}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        ) : null}
                    </section>
                ))}
            </div>
        </div>
    );
}
