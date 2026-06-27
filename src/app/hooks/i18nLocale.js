// i18nLocale.js
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import messagesDefault from '/messages/en.json'

const locales = {
    en: 'English',
    fr: 'Français',
    es: 'Español',
    pt: 'Português',
    ja: '日本语',
    'zh-CN': '简体中文',
    'zh-HK': '繁體中文',
};

const defaultLocale = 'en';

// Module-level cache. EN is seeded once at module load; non-EN locales are
// inserted on first successful dynamic import.
const messagesList = {
    [defaultLocale]: messagesDefault,
};

/**
 * Deep-merge two plain-object messages dictionaries. Values in `override`
 * take precedence; objects are merged recursively. Used to fall back any
 * non-EN locale onto English when a key is missing — translators only need
 * to populate keys they actually translate.
 */
function deepMergeMessages(base, override) {
    if (!override || typeof override !== 'object') return base;
    if (!base || typeof base !== 'object') return override;
    const out = Array.isArray(base) ? [...base] : { ...base };
    for (const k of Object.keys(override)) {
        const a = base?.[k];
        const b = override[k];
        if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
            out[k] = deepMergeMessages(a, b);
        } else {
            out[k] = b;
        }
    }
    return out;
}

export function useI18nLocale() {

    const [locale, setLocale] = useState(defaultLocale);
    const [messages, setMessages] = useState(messagesDefault);

    // M7 fix: track the most-recent locale request so a slow dynamic import
    // that resolves AFTER the user picked a different locale doesn't clobber
    // the newer selection.
    const requestedLocaleRef = useRef(defaultLocale);

    // Track unmount so a slow dynamic import resolving after the consumer
    // unmounts (or after a vitest teardown) does NOT call setState on a
    // dead React tree.
    //
    // MUST set true on (re)mount, not just false on cleanup: React 18 StrictMode
    // (dev) runs mount→unmount→remount, so a cleanup-only ref stays false after
    // the double-invoke and would permanently block every async setMessages —
    // which is exactly the "switch updates <html lang> but text stays English"
    // bug (the dynamic import resolved with correct messages but the
    // !mountedRef guard bailed before setMessages).
    const mountedRef = useRef(true);
    useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
    }, []);

    const switchMessages = useCallback((_locale) => {
        if (!locales[_locale]) {
            return;
        }
        requestedLocaleRef.current = _locale;
        if (messagesList[_locale]) {
            setMessages(messagesList[_locale]);
            return;
        }
        if (_locale === defaultLocale) {
            setMessages(messagesDefault);
            return;
        }
        import(`/messages/${_locale}.json`)
            .then((mod) => {
                // Race guard: ignore if user already picked another locale.
                if (!mountedRef.current || requestedLocaleRef.current !== _locale) return;
                const localeMessages = mod?.default ?? mod;
                const merged = deepMergeMessages(messagesDefault, localeMessages);
                messagesList[_locale] = merged;
                setMessages(merged);
            })
            .catch((err) => {
                // M6 fix: surface load failure rather than silently keep stale
                // messages. Roll locale back to default so HTML lang and the
                // displayed strings stay consistent.
                // eslint-disable-next-line no-console
                console.warn(`[i18n] failed to load locale "${_locale}", falling back to ${defaultLocale}:`, err);
                if (!mountedRef.current || requestedLocaleRef.current !== _locale) return;
                requestedLocaleRef.current = defaultLocale;
                setLocale(defaultLocale);
                setMessages(messagesDefault);
                try { localStorage.setItem('global-locale', defaultLocale); } catch { /* SSR / privacy mode */ }
            });
    }, []);

    const switchLocale = useCallback((value) => {
        // m10 fix: validate before persisting. Previously an invalid value
        // (e.g. 'xx-XX' from a stale settings dropdown) was written into
        // localStorage and replayed on every reload, leaving the HTML lang
        // attribute polluted.
        if (!locales[value]) {
            // eslint-disable-next-line no-console
            console.warn(`[i18n] ignoring switchLocale("${value}") — not in the locales table`);
            return;
        }
        setLocale(value);
        switchMessages(value);
        try { localStorage.setItem('global-locale', value); } catch { /* SSR / privacy mode */ }
    }, [switchMessages]);

    useEffect(() => {
        let stored = defaultLocale;
        try { stored = localStorage.getItem('global-locale') || defaultLocale; } catch { /* SSR */ }
        const initial = locales[stored] ? stored : defaultLocale;
        setLocale(initial);
        switchMessages(initial);
    }, [switchMessages]);

    // n4 fix: stable return identity so consumers using these in effect deps
    // don't re-run on every render.
    return useMemo(() => ({
        locale,
        switchLocale,
        messages,
    }), [locale, switchLocale, messages]);


}

export {
    locales,
    deepMergeMessages,
}
