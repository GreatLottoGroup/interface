# tailwind-v4-design-tokens Specification

## Purpose
TBD - created by syncing change upgrade-tailwind-v4. Update Purpose after archive.
## Requirements
### Requirement: Slash-opacity utilities on custom tokens

The build SHALL generate slash-opacity utilities for every design-token color (e.g. `bg-accent-cyan/15`, `text-warning/80`, `border-success/40`, `ring-*/N`), emitting a `color-mix(...)` color value with a non-`color-mix` fallback.

#### Scenario: Token slash-opacity class is emitted
- **WHEN** the CSS is compiled and a source file references `bg-accent-cyan/15`
- **THEN** the output contains a `.bg-accent-cyan\/15` rule whose background-color resolves to `color-mix(in oklab, var(--color-accent-cyan) 15%, transparent)` under `@supports (color-mix)`, with a plain `var(--color-accent-cyan)` fallback

#### Scenario: No existing usage-site className is edited
- **WHEN** the migration is complete
- **THEN** every `/N` class already present in source (the ~100 across scratchcard/lottery/management/components) renders its intended opacity with zero changes to the `className` strings

### Requirement: Existing token variables preserved for non-Tailwind consumers

The build SHALL keep every existing CSS variable in `tokens.css` (name and value) so that raw `var(--token)` consumers and ConnectKit `ckCustomTheme` continue to resolve unchanged.

#### Scenario: Raw var() consumer unaffected
- **WHEN** a CSS gradient or inline style references `var(--accent-cyan)` or `globals.css` `@layer base` references `var(--bg-base)`
- **THEN** the variable still resolves to its original value (`#00E5FF`, `#0A0E1A`, …) after migration

#### Scenario: ConnectKit theme unaffected
- **WHEN** `ckCustomTheme` maps `--ck-focus-color` to `var(--accent-cyan)` and `--ck-border-radius` to `var(--radius-md)`
- **THEN** those variables resolve identically to pre-migration

### Requirement: Custom gradient utilities

The build SHALL provide the `bg-ball-red` and `bg-ball-blue` utilities producing the same `linear-gradient(135deg, …)` as before.

#### Scenario: Ball gradient utility emitted
- **WHEN** a source file references `bg-ball-red`
- **THEN** the output contains a `.bg-ball-red` rule with `background-image: linear-gradient(135deg, var(--ball-red-from), var(--ball-red-to))`

### Requirement: Enter/exit animation utilities

The build SHALL provide the `animate-in` / `animate-out` family (`fade-*`, `slide-in-from-*`, `zoom-*`) used across toasts, DrawProgress, and Radix-driven popovers.

#### Scenario: Animation classes emitted
- **WHEN** a source file references `animate-in fade-in-0 slide-in-from-bottom-2 zoom-in-95`
- **THEN** each corresponding utility rule is present in the compiled CSS

### Requirement: CSS-first build chain on Tailwind v4

The build SHALL run on Tailwind v4 with a CSS-first configuration: `@import "tailwindcss"` entry, a `@theme` token bridge, `@tailwindcss/postcss` as the PostCSS plugin, and no `tailwind.config.ts`.

#### Scenario: Production build succeeds
- **WHEN** `pnpm build` runs the Next.js static export
- **THEN** the build completes and emits `out/` with no Tailwind/PostCSS errors

#### Scenario: No previously-emitted utility regresses
- **WHEN** the compiled CSS before and after migration are diffed
- **THEN** every utility that v3.4 emitted is still emitted (the only additions are the formerly-dead `/N` classes)
