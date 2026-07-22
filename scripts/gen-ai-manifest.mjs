// scripts/gen-ai-manifest.mjs
// ---------------------------------------------------------------------------
// Emits site-level, reading-AI-facing artifacts into public/:
//   llms.txt, llms-full.txt, ai-guide.en.md, robots.txt, sitemap.xml
// Single source: docs.config.mjs (nav) + docs-content/ (bodies, written to
// public/docs/*.md by gen-docs.mjs, which MUST run first) + address.json.
// Runs after gen-docs.mjs in `pnpm gen:docs`.
// ---------------------------------------------------------------------------
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

import { groups, groupLeaves, allSlugs } from '../docs-content/docs.config.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const PUBLIC_DIR = join(ROOT, 'public');

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/+$/, '');

/** llms.txt per llmstxt.org: H1 + summary blockquote + grouped link lists. */
export function buildLlmsTxt(groupsArg, site, hasMd = () => true) {
    const origin = (site || '').replace(/\/+$/, '');
    const mdUrl = (slug) => `${origin}/docs/${slug}.en.md`;
    const lines = [
        '# GreatLotto Protocol',
        '',
        '> On-chain lottery and scratchcard protocol on Base, Arbitrum, Optimism, and Unichain. Verifiable Pyth Entropy V2 draws, auto-settling prize pools, permissionless scratchcard issuance, and on-chain sales channels. This file indexes the documentation for AI assistants.',
        '',
        '## Start here',
        `- [GreatLotto AI Usage Guide](${origin}/ai-guide.en.md): self-contained overview of the protocol, user flows, economics, and live contract addresses.`,
        '',
    ];
    for (const grp of groupsArg) {
        lines.push(`## ${grp.title.en}`);
        for (const leaf of groupLeaves(grp)) {
            if (leaf.kind === 'links') continue; // no md body
            if (!hasMd(leaf.slug)) continue;
            lines.push(`- [${leaf.title.en}](${mdUrl(leaf.slug)})`);
        }
        lines.push('');
    }
    return lines.join('\n');
}

/** llms-full.txt: every doc body concatenated (reads the .md gen-docs wrote). */
export function buildLlmsFullTxt(groupsArg, publicDir) {
    const parts = ['# GreatLotto Protocol — Full Documentation', ''];
    for (const grp of groupsArg) {
        for (const leaf of groupLeaves(grp)) {
            if (leaf.kind === 'links') continue;
            const file = join(publicDir, 'docs', `${leaf.slug}.en.md`);
            if (!existsSync(file)) continue;
            parts.push(`\n\n---\n\n<!-- ${leaf.slug} -->\n`, readFileSync(file, 'utf8'));
        }
    }
    return parts.join('\n');
}

const AI_CRAWLERS = [
    'GPTBot', 'ChatGPT-User', 'OAI-SearchBot',
    'ClaudeBot', 'anthropic-ai', 'Claude-Web',
    'PerplexityBot', 'Google-Extended', 'CCBot',
];

/** robots.txt: explicitly welcome AI crawlers + everyone, link the sitemap. */
export function buildRobotsTxt(site) {
    const origin = (site || '').replace(/\/+$/, '');
    const blocks = AI_CRAWLERS.map((ua) => `User-agent: ${ua}\nAllow: /`);
    blocks.push('User-agent: *\nAllow: /');
    let out = `${blocks.join('\n\n')}\n`;
    if (origin) out += `\nSitemap: ${origin}/sitemap.xml\n`;
    return out;
}

/** sitemap.xml: homepage + /docs + one URL per doc slug (trailingSlash routes). */
export function buildSitemapXml(site, slugs) {
    const origin = (site || '').replace(/\/+$/, '');
    const paths = ['/', '/docs/', ...slugs.map((s) => `/docs/${s}/`)];
    const urls = paths
        .map((p) => `  <url>\n    <loc>${origin}${p}</loc>\n  </url>`)
        .join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

const PROD_CHAINS = [
    { id: '8453', name: 'Base' },
    { id: '42161', name: 'Arbitrum One' },
    { id: '10', name: 'OP Mainnet' },
    { id: '130', name: 'Unichain' },
];

/** Markdown address block for the AI guide, generated from address.json. */
export function buildAddressSection(addressJson) {
    const out = [];
    for (const { id, name } of PROD_CHAINS) {
        const chain = addressJson[id];
        if (!chain) continue;
        const entries = Object.entries(chain.contracts || {}).filter(([, v]) => v);
        const tokens = Object.entries(chain.payToken || {}).filter(([, v]) => v);
        if (!entries.length && !tokens.length) {
            out.push(`### ${name} (chain ${id})`, '', '_Not yet deployed._', '');
            continue;
        }
        out.push(`### ${name} (chain ${id})`, '');
        for (const [k, v] of tokens) out.push(`- payToken ${k}: \`${v}\``);
        for (const [k, v] of entries) out.push(`- ${k}: \`${v}\``);
        out.push('');
    }
    return out.join('\n');
}

function main() {
    const mdExists = (slug) => existsSync(join(PUBLIC_DIR, 'docs', `${slug}.en.md`));
    writeFileSync(join(PUBLIC_DIR, 'llms.txt'), buildLlmsTxt(groups, SITE, mdExists), 'utf8');
    writeFileSync(join(PUBLIC_DIR, 'llms-full.txt'), buildLlmsFullTxt(groups, PUBLIC_DIR), 'utf8');
    if (!SITE) console.warn('[gen:ai-manifest] NEXT_PUBLIC_SITE_URL unset — links are root-relative.');
    console.log('[gen:ai-manifest] wrote llms.txt, llms-full.txt');

    writeFileSync(join(PUBLIC_DIR, 'robots.txt'), buildRobotsTxt(SITE), 'utf8');
    writeFileSync(join(PUBLIC_DIR, 'sitemap.xml'), buildSitemapXml(SITE, allSlugs), 'utf8');
    console.log('[gen:ai-manifest] wrote robots.txt, sitemap.xml');

    const guideSrc = readFileSync(join(ROOT, 'docs-content', 'ai-guide.en.md'), 'utf8');
    const addressJson = JSON.parse(readFileSync(join(ROOT, 'src', 'app', 'launch', 'address.json'), 'utf8'));
    const guide = guideSrc.replace('<!-- @addresses -->', buildAddressSection(addressJson));
    writeFileSync(join(PUBLIC_DIR, 'ai-guide.en.md'), guide, 'utf8');
    console.log('[gen:ai-manifest] wrote ai-guide.en.md');
}

const invokedDirectly =
    process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) main();
