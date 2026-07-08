import { describe, it, expect, afterEach } from 'vitest'
import useAddress from '../address'
import addressJson from '@/launch/address.json'
import { renderHookWithProviders } from '../../../../../test/renderWithProviders'

// Covers the address-arg branches of getApproveSpender + the payToken
// resolution loop in getTokenName / getTokenDecimals (residual lines).
describe('useAddress — address-arg resolution branches', () => {
  const glc = addressJson['31337'].contracts.GreatCoinContractAddress
  const prizePool = addressJson['31337'].contracts.PrizePoolContractAddress
  const scPrizePool = addressJson['31337'].contracts.ScratchCardPrizePoolContractAddress
  const greatCoin = addressJson['31337'].contracts.GreatCoinContractAddress
  const usdc = addressJson['31337'].payToken.USDC

  it('getApproveSpender(GLC address) → PrizePool (isAddress + isGreatCoin branch)', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.getApproveSpender(glc)).toBe(prizePool)
  })

  it('getApproveSpender(non-GLC ERC20 address) → GreatCoin', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.getApproveSpender(usdc)).toBe(greatCoin)
  })

  it('getScratchCardApproveSpender(GLC address) → ScratchCard PrizePool', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.getScratchCardApproveSpender(glc)).toBe(scPrizePool)
  })

  it('getScratchCardApproveSpender(non-GLC ERC20 address) → GreatCoin (外币路径两场景一致)', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.getScratchCardApproveSpender(usdc)).toBe(greatCoin)
  })

  it('getTokenName resolves a payToken address back to its symbol', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.getTokenName(usdc)).toBe('USDC')
    expect(result.current.getTokenName(glc)).toBe('GLC')
  })

  it('getTokenName returns undefined for an unknown address', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.getTokenName('0x000000000000000000000000000000000000dEaD')).toBeUndefined()
  })

  it('getTokenDecimals resolves a payToken address via the loop branch', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.getTokenDecimals(usdc)).toBe(6)
  })

  it('CoinList includes GLC with the local GreatCoin address', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.CoinList.GLC.address).toBe(greatCoin)
  })
})

describe('useAddress — E2E address override (window.__E2E_ADDRESSES__)', () => {
  const prizePool = addressJson['31337'].contracts.PrizePoolContractAddress
  afterEach(() => { delete globalThis.__E2E_ADDRESSES__ })

  it('deep-merges the injected override onto the static package', () => {
    globalThis.__E2E_ADDRESSES__ = {
      31337: {
        contracts: { ScratchCardContractAddress: '0xE2E_SCRATCH' },
        payToken: { USDC: '0xE2E_USDC' },
        entropy: { entropyProvider: '0xE2E_PROV' },
      },
    }
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.ScratchCardContractAddress).toBe('0xE2E_SCRATCH')
    expect(result.current.payToken.USDC).toBe('0xE2E_USDC')
    expect(result.current.entropyProvider).toBe('0xE2E_PROV')
    // non-overridden static field preserved
    expect(result.current.PrizePoolContractAddress).toBe(prizePool)
  })

  it('ignores an override keyed to a different chain', () => {
    globalThis.__E2E_ADDRESSES__ = { 8453: { contracts: { ScratchCardContractAddress: '0xOTHER' } } }
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.ScratchCardContractAddress).not.toBe('0xOTHER')
  })

  it('never applies the override on a REAL chain, even when that chain is active (31337-only gate)', () => {
    // Hardening: a stray global on mainnet must not redirect real contract/spender addresses.
    globalThis.__E2E_ADDRESSES__ = { 8453: { contracts: { ScratchCardContractAddress: '0xEVIL' } } }
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 8453 })
    expect(result.current.ScratchCardContractAddress).not.toBe('0xEVIL')
    expect(result.current.ScratchCardContractAddress).toBe(addressJson['8453'].contracts.ScratchCardContractAddress)
  })
})
