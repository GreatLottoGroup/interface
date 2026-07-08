// Vitest config used ONLY to produce the unit run's monocart `raw` coverage for merging with E2E
// (see scripts/merge-coverage.mjs). It swaps the coverage provider to `vitest-monocart-coverage`,
// which reads mcr.config.mjs. The normal `pnpm test` / `pnpm test:coverage` keep using the base
// config's built-in v8 provider + thresholds — this file does not touch that gate.
import { defineConfig } from 'vitest/config'
import baseConfig from './vitest.config.js'

export default defineConfig({
  ...baseConfig,
  test: {
    ...baseConfig.test,
    coverage: {
      enabled: true,
      provider: 'custom',
      customProviderModule: 'vitest-monocart-coverage',
    },
  },
})
