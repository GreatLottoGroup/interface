import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';

// Both fonts come from Vercel's `geist` package — bundled woff2 via next/font/local,
// with NO network fetch at build. This matters for the mono font especially: the previous
// JetBrains Mono via next/font/google fetched from Google Fonts, which is unreachable in
// blocked regions, so next/font substituted a local("Arial") face and every `.font-mono`
// number rendered in PROPORTIONAL Arial (misaligned digits, looks heavier). GeistMono ships
// locally and carries its own monospace fallback stack (ui-monospace / SF Mono / Menlo …),
// so `.font-mono` always renders in a real monospace regardless of network.
export const fontSans = GeistSans;
export const fontMono = GeistMono;
