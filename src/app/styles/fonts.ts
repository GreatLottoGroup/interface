import { GeistSans } from 'geist/font/sans';
import { JetBrains_Mono } from 'next/font/google';

// Geist via Vercel's `geist` package (works with Next 14 — no need to upgrade).
export const fontSans = GeistSans;

// variable is --font-mono-src (not --font-mono) so the Tailwind v4 @theme
// token `--font-mono: var(--font-mono-src), …` in globals.css can reference
// it without a self-referential (invalid) declaration at :root.
export const fontMono = JetBrains_Mono({
    subsets: ['latin'],
    display: 'swap',
    variable: '--font-mono-src',
});
