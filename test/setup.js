import '@testing-library/jest-dom/vitest'
import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'

// Stable env for tests that depend on NEXT_PUBLIC_* (e.g. isOwner / address resolution).
// Set before any module import that reads process.env.
process.env.NEXT_PUBLIC_OWNER_ADDRESS = '0xC691F40E4c6eF5B44FA654AB1b5D4e33c880f174'
process.env.NEXT_PUBLIC_BENEFIT_ADDRESS = '0x44be31e860dC7F856715c852F3729DA575f4C246'
process.env.NEXT_PUBLIC_SERVER_URL = 'http://localhost:8080'
process.env.NEXT_PUBLIC_ALCHEMY_API_KEY = 'test-alchemy'
process.env.NEXT_PUBLIC_INFURA_API_KEY = 'test-infura'
process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID = 'test-wc'

afterEach(() => {
  cleanup()
})

if (typeof window !== 'undefined' && !window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

if (typeof globalThis.IntersectionObserver === 'undefined') {
  globalThis.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() { return [] }
    root = null
    rootMargin = ''
    thresholds = []
  }
}
