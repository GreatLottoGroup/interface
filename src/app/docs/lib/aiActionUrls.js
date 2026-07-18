import { absUrl } from '@/lib/siteUrl';

const PROMPT = 'Read this GreatLotto documentation page and help me understand it:';

/** URLs for the docs AI action row. `dl` is the resolved docs locale ('zh' | 'en'). */
export function aiActionUrls(slug, dl) {
    const mdPath = `/docs/${slug}.${dl}.md`;
    const q = encodeURIComponent(`${PROMPT} ${absUrl(mdPath)}`);
    return {
        mdPath,
        claudeUrl: `https://claude.ai/new?q=${q}`,
        chatgptUrl: `https://chatgpt.com/?q=${q}`,
    };
}
