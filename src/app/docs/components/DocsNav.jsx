'use client';

import Link from 'next/link';
import { useSelectedLayoutSegment } from 'next/navigation';
import { useLocale } from 'next-intl';

import { cn } from '@/lib/cn';
import { nav } from '@/docs/_generated/content';
import { docLocaleOf } from '@/docs/lib/docLocale';

/**
 * Docs left navigation, up to three levels: group heading → (optional) product
 * section sub-heading → item links, plus any flat items on the group.
 * `onNavigate` lets the mobile sheet close itself when a link is tapped.
 */
export default function DocsNav({ onNavigate }) {
    const segment = useSelectedLayoutSegment(); // active [slug], or null at /docs
    const dl = docLocaleOf(useLocale());

    const renderItem = (item) => {
        const active = item.slug === segment;
        return (
            <li key={item.slug}>
                <Link
                    href={`/docs/${item.slug}`}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                        'block px-2 py-1.5 rounded-md transition-all',
                        'text-fg-secondary hover:text-fg hover:bg-bg-overlay',
                        active && 'text-fg bg-bg-overlay shadow-[inset_0_0_0_1px_var(--border-subtle)]'
                    )}
                >
                    {item.title[dl]}
                </Link>
            </li>
        );
    };

    return (
        <nav className="text-sm" aria-label="Docs">
            {nav.map((group) => (
                <div key={group.group} className="mb-5">
                    <div className="px-2 mb-1.5 text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-fg-muted">
                        {group.title[dl]}
                    </div>

                    {(group.sections ?? []).map((section) => (
                        <div key={section.key} className="mb-2">
                            <div className="px-2 mt-2 mb-1 text-[0.8rem] font-medium text-fg-secondary/80">
                                {section.title[dl]}
                            </div>
                            <ul className="space-y-0.5 ml-2 pl-2 border-l border-border-subtle">
                                {section.items.map(renderItem)}
                            </ul>
                        </div>
                    ))}

                    {group.items?.length ? (
                        <ul className="space-y-0.5">{group.items.map(renderItem)}</ul>
                    ) : null}
                </div>
            ))}
        </nav>
    );
}
