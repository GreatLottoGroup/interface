'use client';

import { useLocale, useTranslations } from 'next-intl';

import { content } from '@/docs/_generated/content';
import { docLocaleOf } from '@/docs/lib/docLocale';
import DocActions from './DocActions';
import WhitepaperLinks from './WhitepaperLinks';

/**
 * Renders one doc by slug. Locale is resolved client-side (docs ship both zh
 * and en; non-Chinese UI locales fall back to en, then any-locale, then a
 * not-found message). Body is pre-rendered, sanitized HTML from the build step.
 */
export default function DocView({ slug }) {
    const t = useTranslations('Docs');
    const dl = docLocaleOf(useLocale());
    const doc = content[dl]?.[slug] ?? content.en?.[slug] ?? content.zh?.[slug];

    if (!doc) {
        return <div className="py-16 text-center text-fg-muted">{t('notFound')}</div>;
    }

    const hasToc = doc.kind !== 'links' && Array.isArray(doc.toc) && doc.toc.length > 1;

    return (
        <article>
            <header className="mb-6 pb-4 border-b border-border-subtle">
                <h1 className="text-2xl md:text-3xl font-bold text-fg">{doc.title}</h1>
                {doc.hasMd ? <DocActions slug={slug} /> : null}
            </header>

            <div className="lg:flex lg:gap-8">
                <div className="min-w-0 flex-1">
                    {doc.kind === 'links' ? (
                        <WhitepaperLinks links={doc.links} dl={dl} />
                    ) : (
                        // eslint-disable-next-line react/no-danger -- build-time sanitized (sanitize-html) content only
                        <div className="docs-prose" dangerouslySetInnerHTML={{ __html: doc.html }} />
                    )}
                </div>

                {hasToc && (
                    <aside className="hidden lg:block lg:w-52 shrink-0">
                        <div className="sticky top-24 text-sm">
                            <div className="mb-2 text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-fg-muted">
                                {t('onThisPage')}
                            </div>
                            <ul className="space-y-1.5">
                                {doc.toc.map((h) => (
                                    <li key={h.id} className={h.depth === 3 ? 'pl-3' : ''}>
                                        <a
                                            href={`#${h.id}`}
                                            className="block text-fg-secondary hover:text-accent-cyan transition-colors"
                                        >
                                            {h.text}
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </aside>
                )}
            </div>
        </article>
    );
}
