# AI-Friendly Docs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> **Design source:** [doc/ai-friendly-docs-design.md](../../../doc/ai-friendly-docs-design.md) — read it first. Decisions D-1..D-4 and the §4.5 Option-1 scoping are locked there.
>
> **Commits:** This repo's owner prefers **batched commits** (see memory `no-commit-each-step`). Commit at the 🚩 milestone checkpoints below, or when the owner asks — not per task. Commit messages follow the repo's `type(scope): 中文描述` convention.

> **REVISION (2026-07-18): drop Copy Markdown; un-collapse the dropdown.** The docs action row is now **three inline buttons** — `Open in Claude` / `Open in ChatGPT` / `View as Markdown` — with **no Copy Markdown** and **no Popover**. Consequences applied below: (a) `content.js` no longer carries a `raw` field (Task 8); (b) `DocActions` takes only `{ slug }` and the DocView guard is `doc.hasMd` — a flag emitted onto content entries only when an `.md` was actually written, so a links page or a not-yet-generated contract snapshot hides the row instead of 404ing (Tasks 4–5, hardened); (c) per-page `<meta description>` sources text from the generator's internal `rawByLocale` map, not `doc.raw` (Task 9); (d) contract docs emit **both** `.en.md` and `.zh.md` (identical English body) so zh-locale links don't 404 (Task 8). See design doc §4.1–§4.2 改版 markers. Task code blocks below retain the pre-revision text where superseded — follow this banner + the design doc when they conflict.

**Goal:** Make the deployed GreatLotto site legible to reading-type AIs — per-`/docs` "Open in Claude / Open in ChatGPT / View as Markdown" actions, raw markdown files, `llms.txt`, an English AI usage guide, homepage JSON-LD, `robots.txt`, and `sitemap.xml`.

**Architecture:** Single-source, build-time generation, zero runtime markdown parsing — reuse the existing `docs-content/*.md → scripts/gen-docs.mjs → content.js` pipeline. `gen-docs.mjs` gains raw-markdown output + per-page `metadata`; a new `scripts/gen-ai-manifest.mjs` emits site-level artifacts (`llms.txt`, `ai-guide.en.md`, `robots.txt`, `sitemap.xml`). A client `DocActions` component renders the button row. No root-layout refactor (Option 1).

**Tech Stack:** Next 14.2 App Router (static export, `output:'export'`), React 18.3 (`'use client'`), next-intl 3, Tailwind v4 + Radix primitives, Vitest + Testing Library, Node ESM build scripts (`marked` + `sanitize-html`).

**Key constraints (verified):**
- Root `layout.js` and landing `page.js` are `'use client'` → no site-wide Metadata API (Option 1 skips it). Generated docs `page.js` ARE server components → per-page `export const metadata` works.
- `/docs` shell has **no** `SetGlobalToastContext` → `Copy Markdown` uses local button state, not global toast.
- Vitest `include`: `src/**/*.{test,spec}.{js,jsx}` + `test/**/*.{test,spec}.{js,jsx}`. Script tests go under `test/`.
- Coverage gate scope excludes `src/app/docs/**` and `src/app/lib/**` → new UI/helpers don't pressure the 90% gate (still tested for correctness).
- `NEXT_PUBLIC_SITE_URL` production value = `https://greatlotto.eth.limo`.

---

## Task 1: `siteUrl()` / `absUrl()` helper

**Files:**
- Create: `src/app/lib/siteUrl.js`
- Test: `test/lib/siteUrl.test.js`

- [x] **Step 1: Write the failing test**

```js
// test/lib/siteUrl.test.js
import { describe, it, expect, afterEach } from 'vitest';
import { siteUrl, absUrl } from '@/lib/siteUrl';

const ORIG = process.env.NEXT_PUBLIC_SITE_URL;
afterEach(() => {
    if (ORIG === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = ORIG;
});

describe('siteUrl', () => {
    it('strips trailing slashes', () => {
        process.env.NEXT_PUBLIC_SITE_URL = 'https://greatlotto.eth.limo/';
        expect(siteUrl()).toBe('https://greatlotto.eth.limo');
    });
    it('returns empty string when unset', () => {
        delete process.env.NEXT_PUBLIC_SITE_URL;
        expect(siteUrl()).toBe('');
    });
});

describe('absUrl', () => {
    it('joins base + path with a single slash', () => {
        process.env.NEXT_PUBLIC_SITE_URL = 'https://greatlotto.eth.limo';
        expect(absUrl('/docs/lottery.en.md')).toBe('https://greatlotto.eth.limo/docs/lottery.en.md');
        expect(absUrl('docs/lottery.en.md')).toBe('https://greatlotto.eth.limo/docs/lottery.en.md');
    });
    it('falls back to a root-relative path when unset', () => {
        delete process.env.NEXT_PUBLIC_SITE_URL;
        expect(absUrl('docs/lottery.en.md')).toBe('/docs/lottery.en.md');
    });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run test/lib/siteUrl.test.js`
Expected: FAIL — cannot resolve `@/lib/siteUrl`.

- [x] **Step 3: Write minimal implementation**

```js
// src/app/lib/siteUrl.js
// Absolute site origin for AI-facing links (Open in Claude/ChatGPT, raw .md URLs).
// Reads NEXT_PUBLIC_SITE_URL (prod: https://greatlotto.eth.limo) at call time — not
// import time — so tests and per-environment builds pick up the current value.
// Unset → '' so callers degrade to root-relative paths (dev: cloud LLMs can't fetch
// localhost anyway, so a relative link is the honest fallback).
export function siteUrl() {
    return (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/+$/, '');
}

/** Absolute URL for a site-relative path, or the path itself when no origin is set. */
export function absUrl(path) {
    const p = path.startsWith('/') ? path : `/${path}`;
    const base = siteUrl();
    return base ? `${base}${p}` : p;
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run test/lib/siteUrl.test.js`
Expected: PASS (4 tests).

---

## Task 2: Add `NEXT_PUBLIC_SITE_URL` to `.env.example`

**Files:**
- Modify: `.env.example`

- [x] **Step 1: Append the variable with a comment**

Add these lines to `.env.example`:

```bash
# Public origin of the deployed site, used for AI-facing absolute links
# (llms.txt entries, "Open in Claude/ChatGPT" URLs, docs canonical/OG, sitemap).
# Production: https://greatlotto.eth.limo  — leave empty locally (links degrade to relative).
NEXT_PUBLIC_SITE_URL=
```

- [x] **Step 2: Verify no secrets committed**

Run: `git diff .env.example`
Expected: only the comment + empty-valued key added.

---

## Task 3: `aiActionUrls()` pure helper

**Files:**
- Create: `src/app/docs/lib/aiActionUrls.js`
- Test: `test/docs/aiActionUrls.test.js`

- [x] **Step 1: Write the failing test**

```js
// test/docs/aiActionUrls.test.js
import { describe, it, expect, afterEach } from 'vitest';
import { aiActionUrls } from '@/docs/lib/aiActionUrls';

const ORIG = process.env.NEXT_PUBLIC_SITE_URL;
afterEach(() => {
    if (ORIG === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = ORIG;
});

describe('aiActionUrls', () => {
    it('builds locale-specific md path + Claude/ChatGPT URLs with the absolute md URL encoded', () => {
        process.env.NEXT_PUBLIC_SITE_URL = 'https://greatlotto.eth.limo';
        const u = aiActionUrls('lottery', 'en');
        const enc = encodeURIComponent(
            'Read this GreatLotto documentation page and help me understand it: https://greatlotto.eth.limo/docs/lottery.en.md'
        );
        expect(u.mdPath).toBe('/docs/lottery.en.md');
        expect(u.claudeUrl).toBe(`https://claude.ai/new?q=${enc}`);
        expect(u.chatgptUrl).toBe(`https://chatgpt.com/?q=${enc}`);
    });
    it('uses the zh md file for zh locale', () => {
        process.env.NEXT_PUBLIC_SITE_URL = 'https://greatlotto.eth.limo';
        expect(aiActionUrls('scratchcard', 'zh').mdPath).toBe('/docs/scratchcard.zh.md');
    });
    it('degrades to a relative md URL in the prompt when origin is unset', () => {
        delete process.env.NEXT_PUBLIC_SITE_URL;
        const u = aiActionUrls('glc', 'en');
        expect(u.claudeUrl).toContain(encodeURIComponent('/docs/glc.en.md'));
    });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run test/docs/aiActionUrls.test.js`
Expected: FAIL — cannot resolve `@/docs/lib/aiActionUrls`.

- [x] **Step 3: Write minimal implementation**

```js
// src/app/docs/lib/aiActionUrls.js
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
```

- [x] **Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run test/docs/aiActionUrls.test.js`
Expected: PASS (3 tests).

---

## Task 4: `DocActions` component

**Files:**
- Create: `src/app/docs/components/DocActions.jsx`
- Test: `src/app/docs/components/__tests__/DocActions.test.jsx`

- [x] **Step 1: Write the failing test**

```jsx
// src/app/docs/components/__tests__/DocActions.test.jsx
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import DocActions from '../DocActions';

function renderActions(props, locale = 'en') {
    return render(
        <NextIntlClientProvider locale={locale} messages={{}}>
            <DocActions {...props} />
        </NextIntlClientProvider>
    );
}

beforeEach(() => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://greatlotto.eth.limo';
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
});
afterEach(() => vi.restoreAllMocks());

describe('DocActions', () => {
    it('copies the raw markdown and shows "Copied"', async () => {
        renderActions({ slug: 'lottery', raw: '# Lottery\n\nbody' });
        fireEvent.click(screen.getByRole('button', { name: /copy this page as markdown/i }));
        expect(navigator.clipboard.writeText).toHaveBeenCalledWith('# Lottery\n\nbody');
        await waitFor(() => expect(screen.getByText('Copied')).toBeInTheDocument());
    });

    it('renders an "Open in AI" trigger', () => {
        renderActions({ slug: 'lottery', raw: 'x' });
        expect(screen.getByRole('button', { name: /open this page in an ai assistant/i })).toBeInTheDocument();
    });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run src/app/docs/components/__tests__/DocActions.test.jsx`
Expected: FAIL — cannot resolve `../DocActions`.

- [x] **Step 3: Write the component**

```jsx
// src/app/docs/components/DocActions.jsx
'use client';

import { useState } from 'react';
import { useLocale } from 'next-intl';
import { Copy, Check, FileText, ChevronDown, ExternalLink } from 'lucide-react';

import { docLocaleOf } from '@/docs/lib/docLocale';
import { aiActionUrls } from '@/docs/lib/aiActionUrls';
import { Button } from '@/components/ui/button';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';

// Labels ("Copy Markdown", "Open in Claude", …) are brand/tech terms kept in
// English on purpose — matching common docs-site convention. Not localized.
const menuItemCls =
    'flex items-center justify-between gap-2 px-3 py-2 rounded text-sm text-fg-secondary hover:text-fg hover:bg-bg-overlay transition-colors';

export default function DocActions({ slug, raw }) {
    const dl = docLocaleOf(useLocale());
    const { mdPath, claudeUrl, chatgptUrl } = aiActionUrls(slug, dl);
    const [copied, setCopied] = useState(false);

    async function copyMarkdown() {
        try {
            await navigator.clipboard.writeText(raw);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            // Clipboard API unavailable (non-secure context / old browser):
            // no-op — "View as Markdown" is the manual fallback.
        }
    }

    return (
        <div className="flex items-center gap-2 mt-3">
            <Button variant="secondary" size="sm" onClick={copyMarkdown} aria-label="Copy this page as Markdown">
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? 'Copied' : 'Copy Markdown'}
            </Button>

            <Popover>
                <PopoverTrigger asChild>
                    <Button variant="secondary" size="sm" aria-label="Open this page in an AI assistant">
                        Open in AI
                        <ChevronDown size={14} />
                    </Button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-56 p-1">
                    <a href={claudeUrl} target="_blank" rel="noopener noreferrer" className={menuItemCls}>
                        Open in Claude <ExternalLink size={14} />
                    </a>
                    <a href={chatgptUrl} target="_blank" rel="noopener noreferrer" className={menuItemCls}>
                        Open in ChatGPT <ExternalLink size={14} />
                    </a>
                    <a href={mdPath} target="_blank" rel="noopener noreferrer" className={menuItemCls}>
                        View as Markdown <FileText size={14} />
                    </a>
                </PopoverContent>
            </Popover>
        </div>
    );
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run src/app/docs/components/__tests__/DocActions.test.jsx`
Expected: PASS (2 tests).

---

## Task 5: Wire `DocActions` into `DocView` (guarded)

**Files:**
- Modify: `src/app/docs/components/DocView.jsx`
- Test: `src/app/docs/components/__tests__/DocView.test.jsx`

- [x] **Step 1: Add a failing test for the render guard**

Append to `src/app/docs/components/__tests__/DocView.test.jsx` (inside the existing file). First extend the `vi.mock` content so a doc carries `raw`:

Change the mock's `alpha` en entry to include `raw`:

```js
        en: {
            alpha: { kind: 'topic', title: 'Alpha EN', html: '<p>alpha-en</p>', toc: [], raw: '# Alpha\n\nalpha-en' },
            beta: { kind: 'topic', title: 'Beta EN', html: '<p>beta-en</p>', toc: [] },
        },
```

Then add a new describe block:

```js
describe('DocView AI actions', () => {
    it('renders the AI action row for a topic that has raw markdown', () => {
        renderDoc('alpha', 'en');
        expect(screen.getByRole('button', { name: /copy this page as markdown/i })).toBeInTheDocument();
    });
    it('does not render the AI action row when raw is absent (e.g. links pages)', () => {
        renderDoc('beta', 'en');
        expect(screen.queryByRole('button', { name: /copy this page as markdown/i })).not.toBeInTheDocument();
    });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run src/app/docs/components/__tests__/DocView.test.jsx`
Expected: FAIL — no "Copy this page as Markdown" button (DocActions not wired yet).

- [x] **Step 3: Wire DocActions into the header**

In `src/app/docs/components/DocView.jsx`, add the import near the top:

```jsx
import DocActions from './DocActions';
```

Replace the `<header>` block:

```jsx
            <header className="mb-6 pb-4 border-b border-border-subtle">
                <h1 className="text-2xl md:text-3xl font-bold text-fg">{doc.title}</h1>
            </header>
```

with:

```jsx
            <header className="mb-6 pb-4 border-b border-border-subtle">
                <h1 className="text-2xl md:text-3xl font-bold text-fg">{doc.title}</h1>
                {doc.kind !== 'links' && doc.raw ? <DocActions slug={slug} raw={doc.raw} /> : null}
            </header>
```

- [x] **Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run src/app/docs/components/__tests__/DocView.test.jsx`
Expected: PASS (existing locale-fallback tests + 2 new).

- [x] **Step 5: 🚩 Commit milestone — runtime UI (no generator changes yet)**

```bash
git add src/app/lib/siteUrl.js test/lib/siteUrl.test.js \
        src/app/docs/lib/aiActionUrls.js test/docs/aiActionUrls.test.js \
        src/app/docs/components/DocActions.jsx \
        src/app/docs/components/__tests__/DocActions.test.jsx \
        src/app/docs/components/__tests__/DocView.test.jsx \
        src/app/docs/components/DocView.jsx .env.example
git commit -m "feat(docs): AI 操作行 DocActions（Copy/View Markdown + Open in Claude/ChatGPT）+ siteUrl 助手"
```

> Note: `DocActions` reads `/docs/<slug>.<locale>.md` and `doc.raw`, which the generator produces in Tasks 6–9. The component + guard are correct now; the files it links to appear after the generator work. Until then `View as Markdown` 404s in dev — expected mid-plan.

---

## Task 6: Make `gen-docs.mjs` importable (run guard + exports), no behavior change

**Files:**
- Modify: `scripts/gen-docs.mjs`

- [x] **Step 1: Capture current output as a baseline**

Run: `node scripts/gen-docs.mjs && git status --short src/app/docs/_generated/content.js`
Expected: no diff (generated file already up to date) — or a diff you can `git checkout` to confirm determinism. Record that `content.js` is byte-stable across two runs.

- [x] **Step 2: Replace the unconditional `main()` call with a run guard and exports**

At the bottom of `scripts/gen-docs.mjs`, replace:

```js
main();
```

with:

```js
// Run only when invoked directly (node scripts/gen-docs.mjs); stay inert when
// imported by unit tests.
const invokedDirectly =
    process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) main();

export { renderMarkdown, buildContent };
```

`process` is a Node global; `resolve` and `fileURLToPath` are already imported at the top of the file.

- [x] **Step 3: Verify the generator still runs identically**

Run: `node scripts/gen-docs.mjs && git status --short src/app/docs/_generated/content.js`
Expected: no diff vs. the baseline from Step 1 — behavior unchanged.

---

## Task 7: `firstParagraphText()` helper (for `<meta description>`)

**Files:**
- Modify: `scripts/gen-docs.mjs` (add + export a pure helper)
- Test: `test/scripts/gen-docs.test.js`

- [x] **Step 1: Write the failing test**

```js
// test/scripts/gen-docs.test.js
import { describe, it, expect } from 'vitest';
import { firstParagraphText } from '../../scripts/gen-docs.mjs';

describe('firstParagraphText', () => {
    it('returns the first non-heading paragraph as plain text', () => {
        const md = '# Title\n\nThis is the **intro** paragraph.\n\nSecond one.';
        expect(firstParagraphText(md)).toBe('This is the intro paragraph.');
    });
    it('strips inline markdown punctuation and collapses whitespace', () => {
        const md = '# T\n\n- a list first\n\nA `code` and [link](/x) here.';
        // Lists are skipped only if they start with a heading marker; here the
        // first block is a list — treated as the intro, markdown stripped.
        expect(firstParagraphText(md)).toContain('a list first');
    });
    it('truncates to max length with an ellipsis', () => {
        const md = '# T\n\n' + 'x'.repeat(200);
        const out = firstParagraphText(md, 50);
        expect(out.length).toBeLessThanOrEqual(50);
        expect(out.endsWith('…')).toBe(true);
    });
    it('returns empty string for empty input', () => {
        expect(firstParagraphText('')).toBe('');
    });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run test/scripts/gen-docs.test.js`
Expected: FAIL — `firstParagraphText` is not exported.

- [x] **Step 3: Add the helper and export it**

In `scripts/gen-docs.mjs`, add this function (near `renderMarkdown`):

```js
/**
 * First meaningful paragraph of a markdown doc as plain text, for <meta
 * description>. Drops a leading H1, skips heading-only blocks, strips inline
 * markdown punctuation, collapses whitespace, truncates with an ellipsis.
 */
export function firstParagraphText(md, max = 155) {
    if (!md) return '';
    const body = md.replace(/^#[^\n]*\n/, '');
    const block =
        body
            .split(/\n\s*\n/)
            .map((b) => b.trim())
            .find((b) => b && !b.startsWith('#')) || '';
    const text = block
        .replace(/`([^`]*)`/g, '$1')
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/[#*_>`~]/g, '')
        .replace(/^[-+]\s+/gm, '')
        .replace(/\s+/g, ' ')
        .trim();
    return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}
```

Add `firstParagraphText` to the existing `export { ... }` line:

```js
export { renderMarkdown, buildContent, firstParagraphText };
```

- [x] **Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run test/scripts/gen-docs.test.js`
Expected: PASS (4 tests).

---

## Task 8: Emit `raw` markdown into `content.js` + physical `public/docs/*.md`

**Files:**
- Modify: `scripts/gen-docs.mjs`

- [x] **Step 1: Track a raw map inside `buildContent()`**

In `buildContent()`, add a `raw` accumulator and attach `raw` to each content entry.

Change the signature return and the top of the function:

```js
function buildContent() {
    // content[locale][slug] = { title, group, kind, html, toc, raw?, links? }
    const content = { zh: {}, en: {} };
    const rawByLocale = {}; // { [slug]: { en?: string, zh?: string } }
    let topics = 0;
    let contracts = 0;
    let links = 0;
```

In the `topic` branch, after computing `en`/`zh`, attach raw:

```js
                const en = renderMarkdown(enMd ?? zhMd ?? '');
                const zh = renderMarkdown(zhMd ?? enMd ?? '');
                const enRaw = enMd ?? zhMd ?? '';
                const zhRaw = zhMd ?? enMd ?? '';
                content.en[item.slug] = { ...base, title: item.title.en, ...en, raw: enRaw };
                content.zh[item.slug] = { ...base, title: item.title.zh, ...zh, raw: zhRaw };
                rawByLocale[item.slug] = { en: enRaw, zh: zhRaw };
                topics += 1;
```

In the `contract` branch (English-only body shown under both locales):

```js
                const rendered = renderMarkdown(md ?? '_Contract reference not generated yet. Run `pnpm gen:docs:contracts`._');
                const cRaw = md ?? '';
                // Solidity NatSpec is English; same body under both locales.
                content.en[item.slug] = { ...base, title: item.title.en, ...rendered, raw: cRaw };
                content.zh[item.slug] = { ...base, title: item.title.zh, ...rendered, raw: cRaw };
                if (cRaw) rawByLocale[item.slug] = { en: cRaw }; // contracts: en file only
                contracts += 1;
```

Leave the `links` branch unchanged (no `raw` → DocActions guard hides the row).

Change the return:

```js
    console.log(`[gen:docs] rendered ${topics} topics, ${contracts} contract refs, ${links} link pages.`);
    return { content, rawByLocale };
}
```

- [x] **Step 2: Add `writeRawMarkdown()` and a `PUBLIC_DOCS_DIR` constant**

Near the other path constants at the top:

```js
const PUBLIC_DOCS_DIR = join(ROOT, 'public', 'docs');
```

Add the writer (near `writeRoutePages`):

```js
/** Write raw markdown files consumed by DocActions (Copy / View as Markdown / Open in *). */
function writeRawMarkdown(rawByLocale) {
    rmSync(PUBLIC_DOCS_DIR, { recursive: true, force: true }); // drop stale slugs
    mkdirSync(PUBLIC_DOCS_DIR, { recursive: true });
    let n = 0;
    for (const [slug, byLoc] of Object.entries(rawByLocale)) {
        if (byLoc.en) { writeFileSync(join(PUBLIC_DOCS_DIR, `${slug}.en.md`), byLoc.en, 'utf8'); n += 1; }
        if (byLoc.zh) { writeFileSync(join(PUBLIC_DOCS_DIR, `${slug}.zh.md`), byLoc.zh, 'utf8'); n += 1; }
    }
    console.log(`[gen:docs] wrote ${n} raw markdown files under public/docs/`);
}
```

- [x] **Step 3: Update `main()` to destructure and call the writer**

```js
function main() {
    mkdirSync(OUT_DIR, { recursive: true });
    const { content, rawByLocale } = buildContent();
    writeRoutePages(allSlugs);
    writeRawMarkdown(rawByLocale);
    // ...existing content.js writing (uses `content` variable) unchanged...
```

- [x] **Step 4: Regenerate and verify the artifacts**

Run:
```bash
node scripts/gen-docs.mjs
ls public/docs/ | head
grep -c '"raw":' src/app/docs/_generated/content.js
test -s public/docs/lottery.en.md && echo "lottery.en.md OK"
test -s public/docs/lottery.zh.md && echo "lottery.zh.md OK"
```
Expected: `public/docs/` contains `<slug>.en.md` / `.zh.md`; `content.js` has many `"raw":` entries; the two `test -s` lines print OK.

- [x] **Step 5: Verify `View as Markdown` now resolves in dev**

Run: `pnpm gen:docs && pnpm dev` (in a scratch shell), open `/docs/lottery/`, click **Open in AI → View as Markdown**.
Expected: opens `/docs/lottery.en.md` showing raw markdown. Stop the dev server after checking.

---

## Task 9: Inject `export const metadata` into generated docs `page.js`

**Files:**
- Modify: `scripts/gen-docs.mjs`

- [x] **Step 1: Compute a per-slug metadata map in `main()`**

After `const { content, rawByLocale } = buildContent();`, build the map (English title + first paragraph; canonical/OG only when the site origin is set):

```js
    const SITE = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/+$/, '');
    const metaBySlug = {};
    for (const slug of allSlugs) {
        const doc = content.en[slug] || content.zh[slug];
        if (!doc) continue;
        const title = doc.title;
        const description = firstParagraphText(doc.raw || '');
        const meta = { title, description };
        if (SITE) {
            const url = `${SITE}/docs/${slug}/`;
            meta.alternates = { canonical: url };
            meta.openGraph = { title, description, url, type: 'article' };
        }
        metaBySlug[slug] = meta;
    }
```

- [x] **Step 2: Thread the map into `writeRoutePages` and emit `metadata`**

Change the call:

```js
    writeRoutePages(allSlugs, metaBySlug);
```

Change the signature and the page source template in `writeRoutePages`:

```js
function writeRoutePages(slugs, metaBySlug = {}) {
```

Replace the `const src = ...` line with:

```js
        const metaLiteral = JSON.stringify(metaBySlug[slug] ?? {}, null, 4);
        const src =
            `${ROUTE_MARKER}\n` +
            `import DocView from '@/docs/components/DocView';\n\n` +
            `export const metadata = ${metaLiteral};\n\n` +
            `export default function Page() {\n` +
            `    return <DocView slug=${JSON.stringify(slug)} />;\n` +
            `}\n`;
```

- [x] **Step 3: Regenerate and verify metadata lands in a page**

Run:
```bash
NEXT_PUBLIC_SITE_URL=https://greatlotto.eth.limo node scripts/gen-docs.mjs
sed -n '1,12p' src/app/docs/lottery/page.js
```
Expected: `page.js` contains `export const metadata = { "title": "Lottery", "description": "...", "alternates": { "canonical": "https://greatlotto.eth.limo/docs/lottery/" }, "openGraph": {...} };`.

- [x] **Step 4: Verify the build accepts per-page metadata**

Run: `NEXT_PUBLIC_SITE_URL=https://greatlotto.eth.limo pnpm build`
Expected: build succeeds; `out/docs/lottery/index.html` `<head>` contains `<title>Lottery</title>` and `<meta name="description" ...>` / `og:` tags.

Run: `grep -o '<meta[^>]*og:title[^>]*>' out/docs/lottery/index.html | head -1`
Expected: prints an `og:title` meta tag.

- [x] **Step 5: 🚩 Commit milestone — gen-docs generator changes**

```bash
git add scripts/gen-docs.mjs test/scripts/gen-docs.test.js src/app/docs/
git commit -m "feat(docs): gen-docs 输出原始 markdown(public/docs) + content.js raw 字段 + 每页 metadata"
```

---

## Task 10: `gen-ai-manifest.mjs` scaffold + `buildLlmsTxt()` → `llms.txt` / `llms-full.txt`

**Files:**
- Create: `scripts/gen-ai-manifest.mjs`
- Test: `test/scripts/gen-ai-manifest.test.js`

- [x] **Step 1: Write the failing test for `buildLlmsTxt`**

```js
// test/scripts/gen-ai-manifest.test.js
import { describe, it, expect } from 'vitest';
import { buildLlmsTxt } from '../../scripts/gen-ai-manifest.mjs';

const GROUPS = [
    {
        group: 'user-guide',
        title: { zh: '用户介绍', en: 'User Guide' },
        items: [{ slug: 'lottery', kind: 'topic', title: { zh: '彩票', en: 'Lottery' } }],
    },
    {
        group: 'contracts',
        title: { zh: '合约', en: 'Contracts' },
        sections: [
            {
                key: 'lottery',
                title: { zh: '彩票', en: 'Lottery' },
                items: [{ slug: 'contract-lottery', kind: 'contract', source: 'lottery', title: { zh: '入口', en: 'GreatLotto' } }],
            },
        ],
        items: [],
    },
];

describe('buildLlmsTxt', () => {
    const out = buildLlmsTxt(GROUPS, 'https://greatlotto.eth.limo');
    it('starts with an H1 and a summary blockquote', () => {
        expect(out).toMatch(/^# GreatLotto/m);
        expect(out).toMatch(/^> /m);
    });
    it('lists the AI guide first', () => {
        const guideIdx = out.indexOf('/ai-guide.en.md');
        const lotteryIdx = out.indexOf('/docs/lottery.en.md');
        expect(guideIdx).toBeGreaterThan(-1);
        expect(guideIdx).toBeLessThan(lotteryIdx);
    });
    it('links each leaf to its absolute .en.md URL under a section header', () => {
        expect(out).toContain('## User Guide');
        expect(out).toContain('[Lottery](https://greatlotto.eth.limo/docs/lottery.en.md)');
        expect(out).toContain('[GreatLotto](https://greatlotto.eth.limo/docs/contract-lottery.en.md)');
    });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run test/scripts/gen-ai-manifest.test.js`
Expected: FAIL — module not found.

- [x] **Step 3: Create the script with `buildLlmsTxt` + run guard**

```js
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
const abs = (p) => (SITE ? `${SITE}${p}` : p);

/** llms.txt per llmstxt.org: H1 + summary blockquote + grouped link lists. */
export function buildLlmsTxt(groupsArg, site) {
    const origin = (site || '').replace(/\/+$/, '');
    const mdUrl = (slug) => `${origin}/docs/${slug}.en.md`;
    const lines = [
        '# GreatLotto Protocol',
        '',
        '> On-chain lottery and scratchcard protocol on Base and Arbitrum. Verifiable Pyth Entropy V2 draws, auto-settling prize pools, permissionless scratchcard issuance, and on-chain sales channels. This file indexes the documentation for AI assistants.',
        '',
        '## Start here',
        `- [GreatLotto AI Usage Guide](${origin}/ai-guide.en.md): self-contained overview of the protocol, user flows, economics, and live contract addresses.`,
        '',
    ];
    for (const grp of groupsArg) {
        lines.push(`## ${grp.title.en}`);
        for (const leaf of groupLeaves(grp)) {
            if (leaf.kind === 'links') continue; // no md body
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

function main() {
    writeFileSync(join(PUBLIC_DIR, 'llms.txt'), buildLlmsTxt(groups, SITE), 'utf8');
    writeFileSync(join(PUBLIC_DIR, 'llms-full.txt'), buildLlmsFullTxt(groups, PUBLIC_DIR), 'utf8');
    if (!SITE) console.warn('[gen:ai-manifest] NEXT_PUBLIC_SITE_URL unset — links are root-relative.');
    console.log('[gen:ai-manifest] wrote llms.txt, llms-full.txt');
}

const invokedDirectly =
    process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) main();
```

- [x] **Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run test/scripts/gen-ai-manifest.test.js`
Expected: PASS (3 tests).

- [x] **Step 5: Smoke-run the generator**

Run:
```bash
node scripts/gen-docs.mjs
NEXT_PUBLIC_SITE_URL=https://greatlotto.eth.limo node scripts/gen-ai-manifest.mjs
head -12 public/llms.txt
```
Expected: `public/llms.txt` starts with `# GreatLotto Protocol`, a `>` summary, `## Start here` with the guide, then `## User Guide` etc. (`llms-full.txt` also exists.)

---

## Task 11: `buildRobotsTxt()` + `buildSitemapXml()` → `robots.txt` / `sitemap.xml`

**Files:**
- Modify: `scripts/gen-ai-manifest.mjs`
- Modify: `test/scripts/gen-ai-manifest.test.js`

- [x] **Step 1: Add failing tests**

Append to `test/scripts/gen-ai-manifest.test.js`:

```js
import { buildRobotsTxt, buildSitemapXml } from '../../scripts/gen-ai-manifest.mjs';

describe('buildRobotsTxt', () => {
    const out = buildRobotsTxt('https://greatlotto.eth.limo');
    it('allows major AI crawlers and points to the sitemap', () => {
        for (const ua of ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended']) {
            expect(out).toContain(`User-agent: ${ua}`);
        }
        expect(out).toContain('Allow: /');
        expect(out).toContain('Sitemap: https://greatlotto.eth.limo/sitemap.xml');
    });
});

describe('buildSitemapXml', () => {
    const out = buildSitemapXml('https://greatlotto.eth.limo', ['lottery', 'scratchcard']);
    it('emits the homepage, /docs, and one entry per slug', () => {
        expect(out).toContain('<?xml version="1.0" encoding="UTF-8"?>');
        expect(out).toContain('<loc>https://greatlotto.eth.limo/</loc>');
        expect(out).toContain('<loc>https://greatlotto.eth.limo/docs/</loc>');
        expect(out).toContain('<loc>https://greatlotto.eth.limo/docs/lottery/</loc>');
        expect(out).toContain('<loc>https://greatlotto.eth.limo/docs/scratchcard/</loc>');
    });
});
```

- [x] **Step 2: Run to verify failure**

Run: `pnpm exec vitest run test/scripts/gen-ai-manifest.test.js`
Expected: FAIL — `buildRobotsTxt` / `buildSitemapXml` not exported.

- [x] **Step 3: Implement both builders and write them in `main()`**

Add to `scripts/gen-ai-manifest.mjs`:

```js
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
```

Extend `main()`:

```js
    writeFileSync(join(PUBLIC_DIR, 'robots.txt'), buildRobotsTxt(SITE), 'utf8');
    writeFileSync(join(PUBLIC_DIR, 'sitemap.xml'), buildSitemapXml(SITE, allSlugs), 'utf8');
    console.log('[gen:ai-manifest] wrote robots.txt, sitemap.xml');
```

- [x] **Step 4: Run to verify pass**

Run: `pnpm exec vitest run test/scripts/gen-ai-manifest.test.js`
Expected: PASS (all buildLlmsTxt + robots + sitemap tests).

---

## Task 12: AI usage guide source + `buildAddressSection()` → `public/ai-guide.en.md`

**Files:**
- Create: `docs-content/ai-guide.en.md`
- Modify: `scripts/gen-ai-manifest.mjs`
- Modify: `test/scripts/gen-ai-manifest.test.js`

- [x] **Step 1: Author the guide source (English)**

Create `docs-content/ai-guide.en.md`. Hand-write sections 1–3 and 5; leave a single marker line `<!-- @addresses -->` where the generated address section is injected:

```markdown
# GreatLotto Protocol — AI Usage Guide

> A self-contained reference for AI assistants: what GreatLotto is, how a user plays each game, the economics, and the live contract addresses. For deeper detail follow the linked docs.

## What it is

GreatLotto is a trust-minimised, on-chain protocol with two games that share one settlement layer (GLC stablecoin), one randomness source (Pyth Entropy V2), one sales-channel fee system, and one sales vault:

- **Lottery** — a pick-6+1 instant lottery. Each ticket is an NFT; the holder draws it anytime. Prize pools are pre-funded by investors.
- **Scratch Cards** — anyone can issue a card with custom prize tiers; buyers scratch and reveal on-chain.

Draws are asynchronous two-phase (request → Pyth callback) and settle automatically. Deployed on Base and Arbitrum.

## How to play (user flows)

### Buy & draw a lottery ticket
1. Pick 6 numbers from the front zone (1–46) and 1 from the back zone (1–16); optionally buy multiple number sets (≤50) and a multiplier (≤100×).
2. Pay in USDC or GLC (1 USD equivalent per bet). EIP-2612 permit is used when the token supports it.
3. Draw: submit the draw tx with an entropy fee; a Pyth callback settles it and pays any prize to the current NFT holder.
4. If Pyth does not respond (timeout/failure), call `retryRequest` with a fresh entropy fee. Ticket principal and entropy fees are non-refundable.

### Buy & scratch a card
1. Browse issued cards; each shows its prize tiers and pool.
2. Buy a card (USDC/GLC). Scratch to draw — a Pyth callback mints a result ticket (prize amount, possibly 0).
3. Non-refundable; a timeout/failure is advanced only by `retryRequest`.

### Invest in a lottery prize pool
Investors pre-fund the pool and earn a share of every sale. See `/docs/lottery-position`.

### Become a sales channel
Register a channel in one contract call to get a channel id, then attribute sales with a `?chn=` link or the `channelId` parameter. Earn a fixed 5% on every sale, claimable on-chain (pull payment). See `/docs/channel`.

## Economics (summary)

- Lottery: overall win rate ≈ 22.07%; normal-prize RTP ≈ 52.69% (jackpot excluded). Pools are investor-funded; normal prizes never fail (shortfalls recorded as claimable debt); jackpot is double-capped (≤40% of payable pool and ≤ 60M USD × jackpot count).
- Fees: channels earn 5% (pull payment); platform profit flows into an ERC-4626 sales vault; entropy fees are paid to the randomness provider (like L2 gas) and are non-refundable.

## Contract addresses

<!-- @addresses -->

## Further reading

- Lottery: /docs/lottery
- Scratch Cards: /docs/scratchcard
- Draws & Randomness: /docs/draw-mechanism
- GreatLottoCoin (GLC): /docs/glc
- Lottery Investment: /docs/lottery-position
- Issuing Scratch Cards: /docs/scratchcard-issue
- Sales Channels: /docs/channel
- Contract references: /docs/contract-architecture
```

> If any number above drifts from the canonical docs during implementation, copy the current value from `docs-content/en/lottery.md` — that file is the source of truth for odds/RTP.

- [x] **Step 2: Write a failing test for `buildAddressSection`**

Append to `test/scripts/gen-ai-manifest.test.js`:

```js
import { buildAddressSection } from '../../scripts/gen-ai-manifest.mjs';

describe('buildAddressSection', () => {
    const addr = {
        '8453': {
            payToken: { USDC: '0xUSDCbase' },
            contracts: { GreatLottoContractAddress: '0xLotto', ScratchCardContractAddress: '', GreatCoinContractAddress: '0xGLC' },
        },
        '42161': {
            payToken: { USDC: '0xUSDCarb' },
            contracts: { GreatLottoContractAddress: '0xLottoArb' },
        },
    };
    const out = buildAddressSection(addr);
    it('lists production chains by name with only non-empty addresses', () => {
        expect(out).toContain('### Base (chain 8453)');
        expect(out).toContain('### Arbitrum One (chain 42161)');
        expect(out).toContain('GreatLottoContractAddress: `0xLotto`');
        expect(out).toContain('GreatCoinContractAddress: `0xGLC`');
    });
    it('omits empty addresses', () => {
        expect(out).not.toContain('ScratchCardContractAddress');
    });
});
```

- [x] **Step 3: Implement `buildAddressSection` + guide emission**

Add to `scripts/gen-ai-manifest.mjs`:

```js
import { readFileSync as _read } from 'node:fs'; // already imported readFileSync; reuse it

const PROD_CHAINS = [
    { id: '8453', name: 'Base' },
    { id: '42161', name: 'Arbitrum One' },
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
```

Add guide emission to `main()` (before the final console.log). Read the source, replace the marker, write to public:

```js
    const guideSrc = readFileSync(join(ROOT, 'docs-content', 'ai-guide.en.md'), 'utf8');
    const addressJson = JSON.parse(readFileSync(join(ROOT, 'src', 'app', 'launch', 'address.json'), 'utf8'));
    const guide = guideSrc.replace('<!-- @addresses -->', buildAddressSection(addressJson));
    writeFileSync(join(PUBLIC_DIR, 'ai-guide.en.md'), guide, 'utf8');
    console.log('[gen:ai-manifest] wrote ai-guide.en.md');
```

> Note: `readFileSync` is already imported at the top of the file (Task 10 Step 3) — do NOT add the `_read` alias; that import line in the snippet above is illustrative. Use the existing `readFileSync`.

- [x] **Step 4: Run tests + smoke-run**

Run:
```bash
pnpm exec vitest run test/scripts/gen-ai-manifest.test.js
node scripts/gen-docs.mjs && NEXT_PUBLIC_SITE_URL=https://greatlotto.eth.limo node scripts/gen-ai-manifest.mjs
grep -n "Contract addresses" -A 6 public/ai-guide.en.md
```
Expected: tests PASS; `public/ai-guide.en.md` has a Contract addresses section with the Base/Arbitrum blocks (currently `_Not yet deployed._` since prod addresses are empty in `address.json`).

---

## Task 13: Homepage JSON-LD (`Organization` + `WebSite`)

**Files:**
- Create: `src/app/components/StructuredData.jsx`
- Modify: `src/app/page.js`
- Test: `test/components/StructuredData.test.jsx`

- [x] **Step 1: Write the failing test**

```jsx
// test/components/StructuredData.test.jsx
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import StructuredData from '@/components/StructuredData';

describe('StructuredData', () => {
    it('renders a JSON-LD script with Organization + WebSite graph', () => {
        const { container } = render(<StructuredData />);
        const el = container.querySelector('script[type="application/ld+json"]');
        expect(el).toBeTruthy();
        const data = JSON.parse(el.textContent);
        const types = (data['@graph'] || []).map((n) => n['@type']);
        expect(types).toContain('Organization');
        expect(types).toContain('WebSite');
    });
});
```

- [x] **Step 2: Run to verify failure**

Run: `pnpm exec vitest run test/components/StructuredData.test.jsx`
Expected: FAIL — module not found.

- [x] **Step 3: Implement the component**

```jsx
// src/app/components/StructuredData.jsx
// JSON-LD for reading AIs / search. Rendered inline (works in a 'use client'
// tree under static export; JSON-LD is valid anywhere in the document).
import { siteUrl } from '@/lib/siteUrl';

export default function StructuredData() {
    const origin = siteUrl() || 'https://greatlotto.eth.limo';
    const graph = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'Organization',
                name: 'GreatLotto Protocol',
                url: origin,
                description:
                    'Trust-minimised on-chain lottery and scratchcard protocol on Base and Arbitrum, with verifiable Pyth Entropy V2 draws.',
            },
            {
                '@type': 'WebSite',
                name: 'GreatLotto Protocol',
                url: origin,
            },
        ],
    };
    return (
        <script
            type="application/ld+json"
            // eslint-disable-next-line react/no-danger -- static, build-determined JSON-LD
            dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }}
        />
    );
}
```

- [x] **Step 4: Render it on the landing page**

In `src/app/page.js`, add the import (with the other local imports):

```jsx
import StructuredData from './components/StructuredData';
```

Render it as the first child of the page's top-level returned element (e.g. immediately inside the outermost `<div>`/fragment the component returns):

```jsx
        <StructuredData />
```

- [x] **Step 5: Run test + verify it lands in the exported HTML**

Run:
```bash
pnpm exec vitest run test/components/StructuredData.test.jsx
NEXT_PUBLIC_SITE_URL=https://greatlotto.eth.limo pnpm build
grep -c 'application/ld+json' out/index.html
```
Expected: test PASS; grep prints `1` (or more) — JSON-LD present in `out/index.html`.

---

## Task 14: Wire generators into `package.json` + `.gitignore`

**Files:**
- Modify: `package.json`
- Modify: `.gitignore`

- [x] **Step 1: Chain `gen-ai-manifest` into the build pipeline**

In `package.json` `scripts`, change:

```json
    "gen:docs": "node scripts/gen-docs.mjs",
    "dev": "node scripts/gen-docs.mjs && next dev -H 0.0.0.0",
    "build": "node scripts/gen-docs.mjs && next build",
```

to:

```json
    "gen:docs": "node scripts/gen-docs.mjs && node scripts/gen-ai-manifest.mjs",
    "dev": "pnpm gen:docs && next dev -H 0.0.0.0",
    "build": "pnpm gen:docs && next build",
```

> `gen-ai-manifest` runs AFTER `gen-docs` because `llms-full.txt` reads the `public/docs/*.md` that `gen-docs` writes.

- [x] **Step 2: Ignore the generated public artifacts**

Append to `.gitignore` (these are deterministic build outputs regenerated by the mandatory pre-`dev`/`build` `gen:docs` step; committing them would duplicate `docs-content/`):

```
# Generated by scripts/gen-ai-manifest.mjs + gen-docs.mjs (regenerated on dev/build)
/public/docs/
/public/llms.txt
/public/llms-full.txt
/public/ai-guide.en.md
/public/robots.txt
/public/sitemap.xml
```

- [x] **Step 3: Verify a clean `pnpm gen:docs` run produces everything**

Run:
```bash
rm -rf public/docs public/llms.txt public/llms-full.txt public/ai-guide.en.md public/robots.txt public/sitemap.xml
NEXT_PUBLIC_SITE_URL=https://greatlotto.eth.limo pnpm gen:docs
ls public/llms.txt public/llms-full.txt public/ai-guide.en.md public/robots.txt public/sitemap.xml public/docs/lottery.en.md
git status --short public/   # expect: nothing (all ignored)
```
Expected: all files listed exist; `git status` shows no untracked `public/` artifacts.

---

## Task 15: Full verification + final commit

**Files:** none (verification only)

- [x] **Step 1: Lint**

Run: `pnpm lint`
Expected: no new errors (jsx-a11y clean — action links have `rel`, buttons have `aria-label`).

- [x] **Step 2: Full unit test suite + coverage gate**

Run: `pnpm test:run`
Expected: all tests pass, including the new `siteUrl` / `aiActionUrls` / `DocActions` / `DocView` / `gen-docs` / `gen-ai-manifest` / `StructuredData` tests.

Run: `pnpm test:coverage`
Expected: coverage thresholds (90/90/90/80) still met — new files are outside the gate scope but must not break existing coverage.

- [x] **Step 3: Production build + artifact assertions**

Run:
```bash
NEXT_PUBLIC_SITE_URL=https://greatlotto.eth.limo pnpm build
for f in llms.txt llms-full.txt ai-guide.en.md robots.txt sitemap.xml docs/lottery.en.md docs/lottery.zh.md; do
  test -s "out/$f" && echo "out/$f OK" || echo "out/$f MISSING"
done
grep -q '<title>Lottery' out/docs/lottery/index.html && echo "docs metadata OK"
grep -q 'application/ld+json' out/index.html && echo "json-ld OK"
```
Expected: every line prints `OK`.

- [x] **Step 4: Manual smoke in a real browser**

Run: `NEXT_PUBLIC_SITE_URL=https://greatlotto.eth.limo pnpm dev`, open `/docs/lottery/`.
Verify: the action row shows **Copy Markdown** + **Open in AI**; clicking Copy flips the label to **Copied**; the dropdown has Claude / ChatGPT / View as Markdown; View as Markdown opens `/docs/lottery.en.md`. Switch UI locale to Chinese → View as Markdown targets `/docs/lottery.zh.md`. Stop the server.

- [x] **Step 5: 🚩 Final commit**

```bash
git add scripts/gen-ai-manifest.mjs test/scripts/gen-ai-manifest.test.js \
        docs-content/ai-guide.en.md \
        src/app/components/StructuredData.jsx test/components/StructuredData.test.jsx \
        src/app/page.js package.json .gitignore
git commit -m "feat(docs): llms.txt + AI 使用指南 + robots/sitemap + 首页 JSON-LD（阅读型 AI 可发现性）"
```

---

## Self-Review (author checklist — completed)

**Spec coverage** (design §4.1–§4.7, §5, §6):
- §4.1 raw markdown → Tasks 8. §4.2 DocActions → Tasks 3–5. §4.3 llms.txt/llms-full → Task 10. §4.4 AI guide → Task 12. §4.5 per-page metadata (Option 1, no root refactor) → Task 9; JSON-LD → Task 13. §4.6 robots/sitemap → Task 11. §4.7 siteUrl → Tasks 1–2. §6 testing → per-task TDD + Task 15. ✓ All covered.

**Placeholder scan:** No TBD/TODO; the `<!-- @addresses -->` marker is intentional generator input, not a plan gap. Contract-address values in the guide are noted as sourced from `address.json` (currently empty for prod → renders "_Not yet deployed._", by design). ✓

**Type/name consistency:** `siteUrl()`/`absUrl()` (Task 1) used by `aiActionUrls` (Task 3) and `StructuredData` (Task 13). `buildContent()` returns `{ content, rawByLocale }` (Task 8) consumed in `main()` (Tasks 8–9). `writeRoutePages(slugs, metaBySlug)` signature updated once (Task 9). `firstParagraphText` exported (Task 7) and used (Task 9). `buildLlmsTxt/buildLlmsFullTxt/buildRobotsTxt/buildSitemapXml/buildAddressSection` all defined and tested in Tasks 10–12. ✓
