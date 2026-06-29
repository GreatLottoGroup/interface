import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src/app'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./test/setup.js'],
    include: ['src/**/*.{test,spec}.{js,jsx}', 'test/**/*.{test,spec}.{js,jsx}'],
    exclude: ['node_modules', '.next', 'out', 'test/contract/**', 'e2e/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      // Coverage gate scope = the "logic layer" we commit to unit-testing:
      // hooks + lib + contract hooks. Page/layout/template UI is covered by
      // E2E (Playwright) instead — unit-testing those is low-ROI (heavy
      // wagmi/viem/router coupling), so they're out of the % denominator.
      include: [
        'src/app/launch/hooks/**/*.{js,jsx}',
        'src/app/launch/lib/**/*.{js,jsx}',
        'src/app/launch/scratchcard/lib/**/*.{js,jsx}',
        'src/app/launch/scratchcard/hooks/**/*.{js,jsx}',
        'src/app/hooks/**/*.{js,jsx}',
      ],
      exclude: [
        'src/app/**/*.test.*',
        'src/app/**/__tests__/**',
        // Trivial createContext() wrappers — nothing to assert.
        'src/app/**/*Context.js',
        // Presentational toast component that lives under hooks/ for historical
        // reasons; its JSX is component-tier (RTL/E2E), not logic-layer.
        'src/app/launch/hooks/globalToast.js',
        'src/app/sw.js',
        'src/app/abi/**',
      ],
      thresholds: {
        lines: 90,
        functions: 90,
        statements: 90,
        branches: 80,
      },
    },
  },
})
