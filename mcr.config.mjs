// monocart config auto-loaded by `vitest-monocart-coverage` (the custom coverage provider used
// ONLY by vitest.coverage-merge.config.js — the normal `pnpm test:coverage` still uses vitest's
// built-in v8 provider + thresholds, untouched).
//
// Purpose: emit the UNIT test run's coverage as a monocart `raw` dir so scripts/merge-coverage.mjs
// can fold it together with the E2E raw into one combined report. Scope is shared with the E2E
// config so unit and e2e coverage of the same file line up and merge.
import { entryFilter, sourceFilter, sourcePath } from './e2e/setup/coverage.js'

export default {
  name: 'ScratchCard interface · unit coverage',
  outputDir: 'coverage-reports/unit',
  // raw = original data for the merge (inputDir); v8 = standalone unit HTML; lcovonly = CI/compare;
  // console-summary = totals.
  reports: ['v8', 'lcovonly', ['raw', { outputDir: 'raw' }], 'console-summary'],
  entryFilter,
  sourceFilter,
  sourcePath,
}
