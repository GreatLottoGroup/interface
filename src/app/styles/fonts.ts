import { GeistSans } from 'geist/font/sans';
import { JetBrains_Mono } from 'next/font/google';

// Geist via Vercel's `geist` package (works with Next 14 — no need to upgrade).
export const fontSans = GeistSans;

export const fontMono = JetBrains_Mono({
    subsets: ['latin'],
    display: 'swap',
    variable: '--font-mono',
});
