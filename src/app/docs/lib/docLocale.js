// Map a UI locale (en, fr, es, pt, ja, zh-CN, zh-HK) to the docs content locale.
// Docs are authored in ZH + EN; every non-Chinese UI locale falls back to EN.
export function docLocaleOf(locale) {
    return typeof locale === 'string' && locale.toLowerCase().startsWith('zh') ? 'zh' : 'en';
}
