## 1. Baseline snapshot (pre-migration evidence)

- [x] 1.1 Compile the current v3.4 CSS to a fixed output (e.g. `npx tailwindcss -i src/app/styles/tokens.css -c tailwind.config.ts ... -o /tmp/v3.css` against full content globs) and save the emitted utility list as the regression baseline
- [x] 1.2 Confirm in the baseline that the target `/N` classes (`bg-accent-cyan/15`, `text-warning/80`, `border-success/40`, …) are absent — documenting the bug

## 2. Dependency + PostCSS swap

- [x] 2.1 `pnpm remove tailwindcss tailwindcss-animate autoprefixer`
- [x] 2.2 `pnpm add -D tailwindcss@4.3.1 @tailwindcss/postcss tw-animate-css@1.4.0`
- [x] 2.3 Rewrite `postcss.config.js` plugins to `{ '@tailwindcss/postcss': {} }`

## 3. CSS-first config in globals.css

- [x] 3.1 Replace `@tailwind base; @tailwind components; @tailwind utilities;` with `@import "tailwindcss";` and add `@import "tw-animate-css";`
- [x] 3.2 Add a `@theme` block bridging **every** token a utility references → `--color-*` aliases for accent (cyan/violet/pink), bg (base/elevated/overlay), border (subtle/strong), fg (DEFAULT/secondary/muted), status (success/warning/danger); `--radius-*` for sm/md/lg/xl; `--shadow-glowCyan`/`--shadow-glowViolet`; `--font-sans`/`--font-mono`. Each alias points at the existing `tokens.css` variable (e.g. `--color-accent-cyan: var(--accent-cyan)`)
- [x] 3.3 Add `@utility bg-ball-red` and `@utility bg-ball-blue` reproducing the `linear-gradient(135deg, …)` from the ball-stop variables
- [x] 3.4 Keep the existing `@layer base` / `.font-mono` / `.checkbox-base` blocks intact (verify they still compile under v4)
- [x] 3.5 Leave `src/app/styles/tokens.css` values unchanged
- [x] 3.6 Rename next/font mono variable `--font-mono` → `--font-mono-src` (styles/fonts.ts) so the `@theme` `--font-mono` token references it without an invalid self-referential `:root` declaration

## 4. Remove JS config

- [x] 4.1 Delete `tailwind.config.ts` (v4 auto-detects content; theme now lives in `@theme`)
- [x] 4.2 Grep for any remaining `tailwind.config` references (scripts, vitest, IDE config) and clean up

## 5. Verification — output diff

- [x] 5.1 Compile the new v4 CSS via the real `pnpm build` pipeline (the standalone CLI under-detects content from a temp entry; the Next build is authoritative). Shipped CSS = 750 utility classes vs v3's 414.
- [x] 5.2 Diff v3 vs v4 utility sets: (a) confirmed every formerly-dead `/N` class now emits `var(--color-x)` + `@supports` `color-mix(...)` (36 distinct token-slash classes matching usage sites); (b) confirmed no v3 utility regressed — the 18 "only-in-v3" diff entries (`-translate-x-1/2`, `before:absolute`, `placeholder:`, …) all verified present in v4 with different selector text (normalization artifacts, not regressions)

## 6. Verification — build + tests + visual

- [x] 6.1 `pnpm lint` — pre-existing eslint config conflict (`react-hooks` plugin declared twice in `.eslintrc.json` + next config) reproduces on clean HEAD with this change stashed; **not introduced by this change**. No Tailwind-related lint issues.
- [x] 6.2 `pnpm test:run` green — 209 tests / 22 files pass (incl. `cn()`/`tailwind-merge` via DrawStateBadge + AwardEditor component tests; the logged `ContractFunctionRevertedError` is an asserted error, not a failure)
- [x] 6.3 `pnpm build` (static export to `out/`) succeeds — all routes prerendered, no Tailwind/PostCSS/serwist errors
- [x] 6.4 Spot-check verified at the shipped-CSS level (browser pixel check not available headless): all 22 called-out surface classes present and correctly rendered — toasts (`ring-*/40`), DrawProgress (`bg-accent-cyan/5`, `border-success/40`), badges (`bg-*/15`), coinShow (`bg-accent-cyan/15`, `/30`), animations (`animate-in`/`fade-in-0`/`slide-in-from-bottom-2`/`zoom-in-95`/`animate-out`), ball gradients, `shadow-glowCyan`; ConnectKit theme vars still reference unchanged token names

## 7. Wrap-up

- [x] 7.1 Updated `CLAUDE.md` UI section (style stack → v4 CSS-first; design-token bridge; **reversed the obsolete "禁用 /X 透明度修饰" rule** that caused the bug). `doc/ui-redesign-plan.md` got a superseded header note (history preserved). Memory updated (`MEMORY.md` + new `interface-tailwind-v4-upgrade.md`).
- [x] 7.2 Single commit (deps + config + globals + docs) so rollback is one `git revert`
