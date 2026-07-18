'use client';

import { useLocale } from 'next-intl';
import { Sparkles, FileText, ExternalLink } from 'lucide-react';

import { docLocaleOf } from '@/docs/lib/docLocale';
import { aiActionUrls } from '@/docs/lib/aiActionUrls';
import { Button } from '@/components/ui/button';

// Labels ("Open in Claude", …) are brand/tech terms kept in English on purpose
// — matching common docs-site convention. Not localized.
export default function DocActions({ slug }) {
    const dl = docLocaleOf(useLocale());
    const { mdPath, claudeUrl, chatgptUrl } = aiActionUrls(slug, dl);

    return (
        <div className="flex flex-wrap items-center gap-2 mt-3">
            <Button asChild variant="secondary" size="sm">
                <a href={claudeUrl} target="_blank" rel="noopener noreferrer">
                    <Sparkles size={14} />
                    Open in Claude
                    <ExternalLink size={14} />
                </a>
            </Button>
            <Button asChild variant="secondary" size="sm">
                <a href={chatgptUrl} target="_blank" rel="noopener noreferrer">
                    <Sparkles size={14} />
                    Open in ChatGPT
                    <ExternalLink size={14} />
                </a>
            </Button>
            <Button asChild variant="secondary" size="sm">
                <a href={mdPath} target="_blank" rel="noopener noreferrer">
                    <FileText size={14} />
                    View as Markdown
                </a>
            </Button>
        </div>
    );
}
