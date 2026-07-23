'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { Dices, ShieldCheck, Gem, Coins, Handshake, Layers } from 'lucide-react';

import { nav } from '@/docs/_generated/content';
import { docLocaleOf } from '@/docs/lib/docLocale';

/**
 * Platform advantages, in reading order. Each icon chip cycles the brand
 * accents (cyan → violet → pink) so the row echoes the logo gradient without
 * competing with the nav cards below. Classes are spelled out in full so the
 * Tailwind scan keeps them.
 */
const FEATURES = [
    { key: 'randomness', Icon: Dices,       chip: 'text-accent-cyan border-accent-cyan/30 bg-accent-cyan/10' },
    { key: 'solvency',   Icon: ShieldCheck, chip: 'text-accent-violet border-accent-violet/30 bg-accent-violet/10' },
    { key: 'onchain',    Icon: Gem,         chip: 'text-accent-pink border-accent-pink/30 bg-accent-pink/10' },
    { key: 'settlement', Icon: Coins,       chip: 'text-accent-cyan border-accent-cyan/30 bg-accent-cyan/10' },
    { key: 'partners',   Icon: Handshake,   chip: 'text-accent-violet border-accent-violet/30 bg-accent-violet/10' },
    { key: 'chains',     Icon: Layers,      chip: 'text-accent-pink border-accent-pink/30 bg-accent-pink/10' },
];

/** /docs overview: welcome + platform advantages + a card per nav group. */
export default function DocsHome() {
    const t = useTranslations('Docs');
    const dl = docLocaleOf(useLocale());

    return (
        <div>
            <header className="mb-8 pb-5 border-b border-border-subtle">
                <h1 className="text-2xl md:text-3xl font-bold text-fg">{t('home.title')}</h1>
                <p className="mt-2 text-fg-secondary max-w-2xl">{t('home.body')}</p>
            </header>

            <section className="mb-10 overflow-hidden rounded-2xl border border-border-subtle bg-bg-elevated/60">
                {/* Brand hairline — the one bold note; everything below it stays quiet. */}
                <div className="h-px w-full bg-gradient-to-r from-accent-cyan via-accent-violet to-accent-pink" />
                <div className="p-6 md:p-8">
                    <p className="font-mono text-[0.7rem] uppercase tracking-[0.22em] text-accent-cyan/90">
                        {t('home.overview.eyebrow')}
                    </p>
                    <p className="mt-3 max-w-3xl text-lg md:text-xl leading-relaxed text-fg">
                        {t('home.overview.lead')}
                    </p>

                    <div className="mt-8 grid gap-x-6 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
                        {FEATURES.map(({ key, Icon, chip }) => (
                            <div key={key} className="flex gap-3.5">
                                <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${chip}`}>
                                    <Icon size={18} strokeWidth={1.75} />
                                </span>
                                <div className="min-w-0">
                                    <h3 className="text-sm font-semibold text-fg">
                                        {t(`home.overview.features.${key}.title`)}
                                    </h3>
                                    <p className="mt-1 text-[0.85rem] leading-relaxed text-fg-secondary">
                                        {t(`home.overview.features.${key}.desc`)}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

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
