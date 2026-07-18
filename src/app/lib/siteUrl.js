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
