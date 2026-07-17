#!/usr/bin/env node
//
// gen-docs.mjs
// ---------------------------------------------------------------------------
// WHY
//   The /docs section is authored as single-source markdown and rendered as a
//   fully static site (output:'export'). This build step turns every doc into
//   sanitised HTML + a table of contents, and emits ONE generated module
//   (src/app/docs/_generated/content.js) that the /docs route imports. No
//   markdown parsing happens in the browser.
//
//   Output is DETERMINISTIC (no timestamps / no map ordering surprises) so the
//   committed generated file only changes when source content changes — it is
//   regenerated automatically before `next dev` / `next build`.
//
// SOURCES (all under docs-content/)
//   docs.config.mjs      — two-level nav (single source of truth)
//   zh/<slug>.md, en/<slug>.md   — authored topic bodies (kind:'topic')
//   contracts/<source>.md        — generated contract snapshots (kind:'contract', EN, shown in both locales)
//   kind:'links'                 — no body; nav carries the link list
//
// RUN:  pnpm gen:docs   (auto-chained into dev/build)
// ---------------------------------------------------------------------------

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';

import { groups, groupLeaves, allSlugs } from '../docs-content/docs.config.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');                 // interface/
const CONTENT_DIR = join(ROOT, 'docs-content');
const DOCS_DIR = join(ROOT, 'src', 'app', 'docs');
const OUT_DIR = join(DOCS_DIR, '_generated');
const OUT_FILE = join(OUT_DIR, 'content.js');

// Each doc is a FLAT static route (src/app/docs/<slug>/page.js) rather than a
// dynamic [slug] route: `next dev` with output:export throws "missing
// generateStaticParams" for dynamic segments even when it is exported (build
// works, dev does not). Flat routes work in both, matching the repo convention.
const ROUTE_MARKER = '// @generated docs route — DO NOT EDIT.';
const ROUTE_RESERVED = new Set(['_generated', 'components', 'lib', 'styles']);

const LOCALES = ['zh', 'en'];

marked.setOptions({ gfm: true, breaks: false });

const SANITIZE = {
    allowedTags: [
        'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
        'p', 'a', 'ul', 'ol', 'li', 'blockquote',
        'code', 'pre', 'em', 'strong', 'del', 'hr', 'br', 'span',
        'table', 'thead', 'tbody', 'tr', 'th', 'td', 'img',
    ],
    allowedAttributes: {
        a: ['href', 'name', 'target', 'rel'],
        img: ['src', 'alt', 'title'],
        code: ['class'],
        pre: ['class'],
        span: ['class'],
        th: ['align', 'colspan', 'rowspan'],
        td: ['align', 'colspan', 'rowspan'],
        '*': ['id'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    transformTags: {
        // Open absolute links in a new tab, safely.
        a: (tagName, attribs) => {
            if (attribs.href && /^https?:\/\//i.test(attribs.href)) {
                attribs.target = '_blank';
                attribs.rel = 'noopener noreferrer';
            }
            return { tagName, attribs };
        },
    },
};

function slugify(text) {
    return (
        text
            .toLowerCase()
            .replace(/<[^>]+>/g, '')
            .replace(/[^a-z0-9一-龥]+/g, '-')
            .replace(/^-+|-+$/g, '') || 'section'
    );
}

/**
 * Render markdown → { html, toc }. Adds stable, unique ids to h2/h3 and
 * collects them for a right-hand table of contents.
 */
function renderMarkdown(md) {
    const rawHtml = marked.parse(md);
    // Drop the leading H1 — the page title is rendered separately by DocView,
    // so keeping the markdown's own "# Title" would duplicate it.
    const html = sanitizeHtml(rawHtml, SANITIZE).replace(/<h1[^>]*>[\s\S]*?<\/h1>\s*/, '');

    const toc = [];
    const seen = Object.create(null);
    const withIds = html.replace(/<h([23])([^>]*)>([\s\S]*?)<\/h\1>/g, (_m, lvl, attrs, inner) => {
        // Strip inline tags, then decode the entities marked emitted — the TOC
        // label is rendered as a React text node, so "&amp;" would show literally.
        const textOnly = inner
            .replace(/<[^>]+>/g, '')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'")
            .trim();
        let id = slugify(textOnly);
        if (seen[id]) { seen[id] += 1; id = `${id}-${seen[id]}`; } else { seen[id] = 1; }
        toc.push({ depth: Number(lvl), text: textOnly, id });
        // sanitize dropped ids on headings unless present; re-add ours explicitly
        return `<h${lvl} id="${id}">${inner}</h${lvl}>`;
    });

    return { html: withIds, toc };
}

function readIfExists(path) {
    if (!existsSync(path)) return null;
    const s = readFileSync(path, 'utf8');
    // Treat an empty/whitespace-only file as absent so the locale fallback
    // (enMd ?? zhMd) and the MISSING warning both work correctly.
    return s.trim() ? s : null;
}

function buildContent() {
    // content[locale][slug] = { title, group, kind, html, toc, links? }
    const content = { zh: {}, en: {} };
    let topics = 0;
    let contracts = 0;
    let links = 0;

    for (const grp of groups) {
        for (const item of groupLeaves(grp)) {
            const base = { group: grp.group, kind: item.kind };

            if (item.kind === 'topic') {
                const enMd = readIfExists(join(CONTENT_DIR, 'en', `${item.slug}.md`));
                const zhMd = readIfExists(join(CONTENT_DIR, 'zh', `${item.slug}.md`));
                if (!enMd && !zhMd) {
                    console.warn(`[gen:docs] MISSING topic body for "${item.slug}" (zh/en) — page will be empty`);
                }
                const en = renderMarkdown(enMd ?? zhMd ?? '');
                const zh = renderMarkdown(zhMd ?? enMd ?? '');
                content.en[item.slug] = { ...base, title: item.title.en, ...en };
                content.zh[item.slug] = { ...base, title: item.title.zh, ...zh };
                topics += 1;
            } else if (item.kind === 'contract') {
                const md = readIfExists(join(CONTENT_DIR, 'contracts', `${item.source}.md`));
                if (!md) {
                    console.warn(`[gen:docs] MISSING contract snapshot "${item.source}.md" — run \`pnpm gen:docs:contracts\``);
                }
                const rendered = renderMarkdown(md ?? '_Contract reference not generated yet. Run `pnpm gen:docs:contracts`._');
                // Solidity NatSpec is English; same body under both locales.
                content.en[item.slug] = { ...base, title: item.title.en, ...rendered };
                content.zh[item.slug] = { ...base, title: item.title.zh, ...rendered };
                contracts += 1;
            } else if (item.kind === 'links') {
                for (const loc of LOCALES) {
                    content[loc][item.slug] = { ...base, title: item.title[loc], html: '', toc: [], links: item.links };
                }
                links += 1;
            }
        }
    }

    console.log(`[gen:docs] rendered ${topics} topics, ${contracts} contract refs, ${links} link pages.`);
    return content;
}

/** Emit one flat static route page per slug, and remove stale generated ones. */
function writeRoutePages(slugs) {
    const slugSet = new Set(slugs);

    // Remove stale generated route dirs (a slug that no longer exists).
    for (const name of readdirSync(DOCS_DIR)) {
        if (ROUTE_RESERVED.has(name)) continue;
        const dir = join(DOCS_DIR, name);
        let isDir = false;
        try { isDir = statSync(dir).isDirectory(); } catch { continue; }
        if (!isDir) continue;
        const pageFile = join(dir, 'page.js');
        if (!existsSync(pageFile)) continue;
        const head = readFileSync(pageFile, 'utf8').slice(0, ROUTE_MARKER.length);
        if (head === ROUTE_MARKER && !slugSet.has(name)) {
            rmSync(dir, { recursive: true, force: true });
            console.log(`[gen:docs] removed stale route /docs/${name}`);
        }
    }

    for (const slug of slugs) {
        // Guard: never write a route page into a reserved dir or from a
        // malformed slug (could clobber real code under src/app/docs/).
        if (ROUTE_RESERVED.has(slug) || !/^[a-z0-9-]+$/.test(slug)) {
            console.warn(`[gen:docs] SKIP invalid/reserved slug "${slug}" — no route page written`);
            continue;
        }
        const dir = join(DOCS_DIR, slug);
        mkdirSync(dir, { recursive: true });
        const src = `${ROUTE_MARKER}\nimport DocView from '@/docs/components/DocView';\n\nexport default function Page() {\n    return <DocView slug=${JSON.stringify(slug)} />;\n}\n`;
        writeFileSync(join(dir, 'page.js'), src, 'utf8');
    }
    console.log(`[gen:docs] wrote ${slugs.length} flat route pages under src/app/docs/`);
}

function main() {
    mkdirSync(OUT_DIR, { recursive: true });
    const content = buildContent();
    writeRoutePages(allSlugs);

    const file = [
        '// @generated by scripts/gen-docs.mjs — DO NOT EDIT.',
        '// Regenerated from docs-content/ before `next dev` / `next build` (pnpm gen:docs).',
        '',
        `export const nav = ${JSON.stringify(groups, null, 2)};`,
        '',
        `export const content = ${JSON.stringify(content, null, 2)};`,
        '',
        'const _docs = { nav, content };',
        'export default _docs;',
        '',
    ].join('\n');

    writeFileSync(OUT_FILE, file, 'utf8');
    console.log(`[gen:docs] wrote src/app/docs/_generated/content.js`);
}

main();
