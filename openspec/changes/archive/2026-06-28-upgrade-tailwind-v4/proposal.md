## Why

The interface repo maps its design tokens to bare CSS variables in `tailwind.config.ts` (e.g. `cyan: 'var(--accent-cyan)'`). In Tailwind v3.4 a color defined as a bare `var()` without an `<alpha-value>` placeholder makes the slash-opacity utility **fail to generate entirely** — `bg-accent-cyan/15`, `text-warning/80`, `border-success/40` and ~100 similar classes across the scratchcard / lottery / management UI are silently dead (the class is never emitted, so the element falls back to default styling). Tailwind v4 fixes this natively by emitting `color-mix(...)` for token colors, so the opacity modifiers work as written. Upgrading is the root-cause fix and modernizes the build chain.

## What Changes

- Upgrade `tailwindcss` `^3.4.19` → `4.3.1`, add `@tailwindcss/postcss`, remove `autoprefixer` (v4 has it built in). **BREAKING** (build-chain): raises minimum browser baseline to Safari 16.4+ / Chrome 111+ / Firefox 128+ (already confirmed acceptable).
- Adopt **CSS-first** config: delete `tailwind.config.ts`; move colors / radius / shadow / font / background-image into a `@theme` block in `globals.css`. v4 auto-detects content paths.
- Change CSS entry `@tailwind base/components/utilities` → `@import "tailwindcss"`.
- Replace `tailwindcss-animate@1.0.7` (a JS plugin, v4-incompatible) with `tw-animate-css@1.4.0`, imported via CSS `@import "tw-animate-css"`.
- Replace `postcss.config.js` plugins `{ tailwindcss, autoprefixer }` → `{ '@tailwindcss/postcss' }`.
- **Two-layer token bridge** (zero visual regression): keep every existing `--accent-cyan`/`--bg-base`/… variable in `tokens.css` untouched (151 raw `var()` consumers + ConnectKit `customTheme` read them directly); add `--color-*` / `--radius-*` / `--shadow-*` aliases in `@theme` that point at the existing variables, so v4 generates the utilities (and their `color-mix` opacity variants) without renaming anything.
- Rebuild the two `backgroundImage` gradient utilities (`bg-ball-red` / `bg-ball-blue`, in active use) via `@utility` blocks.
- Net effect on usage sites: the ~100 dead `/N` classes start working; **no source `className` strings are edited**.

## Capabilities

### New Capabilities
- `tailwind-v4-design-tokens`: Tailwind v4 CSS-first build integration — how design tokens defined in `tokens.css` map to generated utilities (including slash-opacity via `color-mix`), how non-Tailwind consumers (raw `var()`, ConnectKit) keep reading the same variables unchanged, and how custom gradient/animation utilities are provided.

### Modified Capabilities
<!-- None: no existing capability spec covers the styling/build layer; behavior of feature specs is unchanged. -->

## Impact

- **Dependencies**: `package.json` (tailwindcss, +@tailwindcss/postcss, +tw-animate-css, −autoprefixer, −tailwindcss-animate); `pnpm-lock.yaml`.
- **Build config**: `postcss.config.js`, `tailwind.config.ts` (deleted), `src/app/globals.css` (entry + `@theme` + `@utility`), `src/app/styles/tokens.css` (unchanged values).
- **Unaffected**: all ~100 `/N` usage sites (no className edits); 151 raw `var()` consumers; ConnectKit `ckCustomTheme` in `launch/layout.js`; contract ABIs / interfaces (no cross-repo impact).
- **Verification surface**: `pnpm build` (static export `out/`), `pnpm test:run`, `pnpm lint`, PWA/`@serwist/next` build, CSS-output diff confirming the dead `/N` classes now emit.
