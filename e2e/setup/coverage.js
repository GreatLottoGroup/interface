// Shared V8-coverage plumbing for the Playwright E2E suite (opt-in via E2E_COVERAGE=1).
//
// Why V8 + monocart, not istanbul-instrumented builds:
//  - The app runs under `next dev` (see playwright.config.js). Chromium already emits
//    per-script V8 coverage over the real dev bundle; monocart maps it back to the
//    original src/app/** sources via the dev sourcemaps. No babel/webpack instrumentation,
//    no separate "coverage build".
//
// How the pieces fit (one anvil + one worker, serial — see playwright.config.js):
//  - global-setup   → cleanCoverageCache()   wipes stale per-test data from the last run
//  - wallet fixture → collectCoverage(page)  after each test, appends that test's V8 list
//                     to e2e/coverage/.cache/ (monocart persists each add() to disk)
//  - global-teardown→ generateCoverageReport() merges the cache into the final report
//
// The filters + sourcePath are also imported by mcr.config.js (unit run) and
// scripts/merge-coverage.mjs (unit⋃e2e merge) so all three scope coverage identically.
import MCR from 'monocart-coverage-reports'

export const COVERAGE_ENABLED = process.env.E2E_COVERAGE === '1' || process.env.E2E_COVERAGE === 'true'

const OUTPUT_DIR = 'e2e/coverage'

// Anchor every path variant at `src/app/` so the SAME source file merges to ONE key across:
//  - the unit run  → absolute FS path  `/Users/.../interface/src/app/launch/hooks/write.js`
//  - the e2e run   → virtual browser path `webpack-internal:///(app-pages-browser)/./src/app/...`
//                    or `_N_E/src/app/...-c356` (eval-source-map anonymous script + hash suffix)
// Without this, unit and e2e coverage of write.js would land under two different paths and never
// combine in the merged report.
export function sourcePath(filePath) {
  let p = String(filePath).replace(/\\/g, '/')
  const at = p.indexOf('src/app/')
  if (at >= 0) p = p.slice(at)
  return p.replace(/(\.[a-z]+)-[0-9a-f]{3,8}$/i, '$1') // drop per-eval-script disambiguator hash
}

// entryFilter runs on the raw V8 entries (per monocart's README "Filtering Results"). Both runners
// expose /src/app/ in the entry url — the browser via `webpack-internal:///(app-pages-browser)/./
// src/app/...`, the unit run via the absolute FS path — so this keeps app modules and drops
// node_modules cheaply (monocart never even unpacks the node_modules sourcemaps).
export function entryFilter(entry) {
  const u = entry.url || ''
  return u.includes('/src/app/') && !u.includes('/node_modules/')
}

// sourceFilter runs on sources unpacked from each entry's sourcemap: keep app logic/UI, drop
// generated ABI, the service worker, stylesheet "coverage", and any test files.
export function sourceFilter(sp) {
  const p = String(sp).replace(/\\/g, '/')
  if (!p.includes('src/app/')) return false
  if (p.includes('/node_modules/')) return false
  if (p.includes('/src/app/abi/')) return false
  if (/\/sw\.js$/.test(p)) return false
  if (/\.css$/.test(p)) return false
  if (/\.(test|spec)\.[jt]sx?$/.test(p)) return false
  return true
}

export const coverageOptions = {
  name: 'ScratchCard interface · E2E coverage',
  outputDir: OUTPUT_DIR,
  // v8 = monocart's rich per-file HTML; lcovonly = machine-readable; raw = original coverage data
  // kept on disk (e2e/coverage/raw) so scripts/merge-coverage.mjs can fold it in via inputDir;
  // console-summary = the totals line printed at teardown.
  reports: ['v8', 'lcovonly', ['raw', { outputDir: 'raw' }], 'console-summary'],
  entryFilter,
  sourceFilter,
  sourcePath,
  cleanCache: false, // we manage cache lifecycle explicitly in setup/teardown
}

export function cleanCoverageCache() {
  return MCR(coverageOptions).cleanCache()
}

// Called from the fixture after each test. `list` is the raw Playwright/CDP V8 array
// (already includes per-script `source`). monocart persists it to the shared cache dir.
export async function collectCoverage(list) {
  if (!list || list.length === 0) return
  await MCR(coverageOptions).add(list)
}

export async function generateCoverageReport() {
  const report = await MCR(coverageOptions).generate()
  return report
}
