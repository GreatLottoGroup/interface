## Context

The interface repo runs Tailwind v3.4.19 with a JS config (`tailwind.config.ts`) that maps every design token to a bare CSS variable, e.g. `accent: { cyan: 'var(--accent-cyan)' }`. The variables themselves live in `src/app/styles/tokens.css` as literal hex / rgba values.

**The bug (empirically confirmed):** In v3.4, a color whose value is a bare `var()` (no `<alpha-value>` placeholder) causes the slash-opacity utility to **not be generated at all**. Compiling `bg-accent-cyan/15` against the project's token setup produces *no* rule — verified by isolating the config and inspecting the emitted CSS:

```
.bg-accent-cyan      { background-color: var(--accent-cyan) }   ✅ emitted
.bg-red-500\/20      { background-color: rgb(239 68 68 / 0.2) } ✅ emitted (built-in color)
.bg-accent-cyan\/15  → (nothing)                                ❌ not emitted
```

~100 such `/N` classes on custom tokens exist across `launch/scratchcard/**`, `launch/lottery/**`, `launch/management/**`, and shared components — all silently dead.

**Constraint that shapes the whole design:** the token variables are consumed by **three** parties, not just Tailwind:
1. Tailwind utilities (via config).
2. **151 raw `var(--token)` references** in CSS gradients, inline styles, and `globals.css` `@layer base`.
3. **ConnectKit `ckCustomTheme`** (`launch/layout.js`) maps `--ck-*` → `var(--bg-elevated)`, `var(--accent-cyan)`, `var(--radius-md)`, etc.

Parties 2 and 3 read the existing variable *names* directly. Renaming or restructuring those variables would break them. Any fix must preserve the existing variable surface exactly.

## Goals / Non-Goals

**Goals:**
- Make custom-token slash-opacity (`bg-accent-cyan/15`, `text-warning/80`, …) actually generate, root-cause, with **no edits to any usage-site `className`**.
- Migrate to Tailwind v4.3.1 CSS-first config (the modern, supported path).
- Zero visual regression for every existing style, including the 151 raw `var()` consumers, ConnectKit theming, gradients, and animations.

**Non-Goals:**
- Auditing or "fixing" individual components' opacity values — they were authored with intent; this change only makes the already-written classes function.
- Changing token *values* (colors stay identical).
- Any cross-repo / contract / ABI change.
- i18n, PWA feature changes — only verifying they still build.

## Decisions

### D1 — CSS-first config over `@config` compatibility shim
v4 supports keeping the old JS config via `@config "tailwind.config.ts"`. **Chosen: full CSS-first** (`@theme` in `globals.css`, delete the JS config). Rationale: the token source of truth is already CSS (`tokens.css`); a `@theme` block sitting beside it keeps tokens and utility generation co-located and is v4's recommended terminal state. Alternative (`@config` shim) was rejected as a half-migration that still can't use `@theme` variables and leaves a stale config file. *(User-confirmed.)*

### D2 — Two-layer token bridge (the core mechanism)
Keep **all** existing variables in `tokens.css` byte-for-byte (`--accent-cyan: #00E5FF`, `--bg-base: …`, `--radius-md: 12px`, `--shadow-glow-cyan: …`). In `globals.css`, add a `@theme` block of **alias variables** that point at them:

```css
@theme {
  --color-accent-cyan: var(--accent-cyan);
  --color-warning:      var(--warning);
  --color-bg-base:      var(--bg-base);
  --radius-md:          var(--radius-md);
  --shadow-glowCyan:    var(--shadow-glow-cyan);
  /* …one alias per token Tailwind must expose… */
}
```

v4 reads the `@theme` namespace (`--color-*`, `--radius-*`, `--shadow-*`, `--font-*`) to generate utilities. **Empirically confirmed** that a `@theme` alias pointing at *another* variable still emits the `color-mix` opacity variant:

```
.bg-accent-cyan\/15 {
  background-color: var(--color-accent-cyan);          /* fallback */
  @supports (color: color-mix(in lab, red, red)) {
    background-color: color-mix(in oklab, var(--color-accent-cyan) 15%, transparent);
  }
}
```

Because the underlying `--accent-cyan` etc. are untouched, parties 2 and 3 (raw `var()`, ConnectKit) are entirely unaffected. Alternative (rewrite `tokens.css` values to channel form `0 229 255` + `rgb(var(--x)/<alpha-value>)`) was rejected: it would break the 151 raw consumers and ConnectKit, which expect ready-to-use color values, not bare channels.

### D3 — Gradients via `@utility`
`bg-ball-red` / `bg-ball-blue` (in active use in `balls.js`, `ball.js`) came from v3 `backgroundImage` config. v4 `@theme` has no `--background-image-*` namespace that produces these named utilities the same way, so reimplement each as an `@utility` block referencing the existing gradient-stop variables. **Empirically confirmed** the `@utility` form emits the identical `linear-gradient(...)`.

### D4 — Animations via `tw-animate-css`
`tailwindcss-animate@1.0.7` is a JS plugin incompatible with v4. The codebase uses `animate-in`/`animate-out` + `fade-*`/`slide-in-from-*`/`zoom-*` enter/exit classes (incl. Radix Popover `data-[state]` driven). **Chosen: `tw-animate-css@1.4.0`**, the v4-native CSS port, via `@import "tw-animate-css"`. **Empirically confirmed** it emits all enter/exit classes the codebase uses (6/6 probed). Rationale: drop-in class-name compatibility means zero component edits.

### D5 — Drop `autoprefixer`, swap PostCSS plugin
v4 bundles prefixing; `postcss.config.js` becomes `{ '@tailwindcss/postcss': {} }`. Removes two deps (`autoprefixer`, `tailwindcss-animate`), adds two (`@tailwindcss/postcss`, `tw-animate-css`).

## Risks / Trade-offs

- **Old-browser fallback shows opacity as fully opaque** → v4 emits a non-`color-mix` fallback (`var(--color-x)` at 100%) for browsers without `color-mix`. On the agreed baseline (Safari 16.4+/Chrome 111+/FF 128+) `color-mix` is supported, so this only affects pre-baseline browsers — accepted.
- **A token used by raw consumers but missing a `@theme` alias** → that utility silently won't generate (same failure class as today). Mitigation: alias **every** token that any `bg-*`/`text-*`/`border-*`/`ring-*`/`rounded-*`/`shadow-*` utility references; the implementation includes a CSS-output diff step that flags any still-missing utility.
- **PWA / `@serwist/next` or Next 14 static export breaks under the new PostCSS plugin** → Mitigation: `pnpm build` to `out/` is a gating verification step; rollback is a single `git revert` of the dependency + config commit (no source-file churn to unwind, since no className edits).
- **`tw-animate-css` class coverage gap vs. `tailwindcss-animate`** → Mitigation: probe confirmed the used set; the build + visual spot-check of animated surfaces (toasts, DrawProgress, Popover) is in tasks.

## Migration Plan

1. Add v4 deps, remove v3 deps, rewrite `postcss.config.js`.
2. Rewrite `globals.css` entry; add `@theme` bridge + `@utility` gradients + `@import "tw-animate-css"`.
3. Delete `tailwind.config.ts`.
4. Compile CSS pre/post and diff: confirm the dead `/N` classes now emit and no previously-emitted utility disappeared.
5. `pnpm lint` + `pnpm test:run` + `pnpm build` all green; spot-check animated surfaces.

**Rollback:** single `git revert` of the change commit — restores config + deps; no usage-site edits exist to reverse.

## Open Questions

None — the three high-risk behaviors (`@theme` var bridging, gradient `@utility`, animate coverage) were resolved by empirical probes against tailwindcss 4.3.1 + tw-animate-css 1.4.0 before this design was written.
