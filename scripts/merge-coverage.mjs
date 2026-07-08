// Merge the unit-test coverage (from `pnpm coverage:unit`) with the E2E coverage (from
// `pnpm e2e:coverage`) into ONE report, so you can see what NEITHER suite exercises.
//
// Both suites emit a monocart `raw` dir (coverage-reports/unit/raw and e2e/coverage/raw); monocart
// merges them natively via inputDir — a real V8 union, not a lossy lcov text merge. Paths line up
// because both go through the shared sourcePath() which anchors every file at src/app/.
//
// Usage:  pnpm coverage:merge      (run coverage:unit and e2e:coverage first)
import { existsSync } from 'node:fs'
import { CoverageReport } from 'monocart-coverage-reports'
import { entryFilter, sourceFilter, sourcePath } from '../e2e/setup/coverage.js'

const candidates = [
  { dir: 'coverage-reports/unit/raw', label: 'unit (pnpm coverage:unit)' },
  { dir: 'e2e/coverage/raw', label: 'e2e (pnpm e2e:coverage)' },
]
const present = candidates.filter((c) => existsSync(c.dir))
const missing = candidates.filter((c) => !existsSync(c.dir))

if (present.length === 0) {
  console.error('[merge] no raw coverage found. Run `pnpm coverage:unit` and `pnpm e2e:coverage` first.')
  process.exit(1)
}
for (const m of missing) {
  console.warn(`[merge] WARNING: ${m.dir} missing — the merged report will exclude ${m.label}.`)
}

const report = new CoverageReport({
  name: 'ScratchCard interface · combined (unit ⋃ E2E) coverage',
  inputDir: present.map((c) => c.dir),
  outputDir: 'coverage-reports/merged',
  reports: ['v8', 'lcovonly', 'console-summary'],
  entryFilter,
  sourceFilter,
  sourcePath,
  cleanCache: true,
})

const result = await report.generate()
console.log(`[merge] combined report → coverage-reports/merged/index.html (sources merged from: ${present.map((c) => c.dir).join(', ')})`)
if (result?.summary?.lines) {
  console.log(`[merge] combined lines: ${result.summary.lines.pct}%`)
}
