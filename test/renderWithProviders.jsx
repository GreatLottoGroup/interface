import React from 'react'
import { render, renderHook } from '@testing-library/react'
import { WagmiProvider, createConfig, http } from 'wagmi'
import { mock } from 'wagmi/connectors'
import { arbitrum, arbitrumSepolia, base, baseSepolia, hardhat } from 'wagmi/chains'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

export const TEST_ACCOUNT = '0xC691F40E4c6eF5B44FA654AB1b5D4e33c880f174'

const CHAIN_MAP = {
  42161: arbitrum,
  421614: arbitrumSepolia,
  8453: base,
  84532: baseSepolia,
  31337: hardhat,
}

// Synthesize a minimal wagmi-compatible chain for chainIds that are NOT in
// the app's supported set (e.g. when testing useAddress's "unknown chainId"
// fallback). Real test cases that need wagmi RPC plumbing should stick to
// the chainIds already in CHAIN_MAP.
function syntheticChain(chainId) {
  return {
    id: chainId,
    name: `synthetic-${chainId}`,
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    rpcUrls: { default: { http: [] } },
  }
}

export function makeWagmiConfig({ chainId = 31337, account = TEST_ACCOUNT } = {}) {
  const chain = CHAIN_MAP[chainId] ?? syntheticChain(chainId)
  return createConfig({
    chains: [chain],
    connectors: [mock({ accounts: [account] })],
    transports: { [chain.id]: http() },
    ssr: false,
  })
}

export function makeWrapper(options = {}) {
  const config = makeWagmiConfig(options)
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  return function Wrapper({ children }) {
    return (
      <WagmiProvider config={config}>
        <QueryClientProvider client={qc}>{children}</QueryClientProvider>
      </WagmiProvider>
    )
  }
}

export function renderWithProviders(ui, options = {}) {
  const Wrapper = makeWrapper(options)
  return render(<Wrapper>{ui}</Wrapper>)
}

export function renderHookWithProviders(callback, options = {}) {
  const { chainId, account, ...rest } = options
  return renderHook(callback, { wrapper: makeWrapper({ chainId, account }), ...rest })
}
