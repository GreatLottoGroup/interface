import { describe, it, expect } from 'vitest'
import useAddress from '../address'
import addressJson from '@/launch/address.json'
import { renderHookWithProviders } from '../../../../../test/renderWithProviders'

describe('useAddress (按 chainId 解析合约/代币地址)', () => {
  it('chainId=31337 (hardhat) 解析到本地合约', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.chainName).toBe('hardhat')
    expect(result.current.GreatLottoContractAddress).toBe(
      addressJson['31337'].contracts.GreatLottoContractAddress,
    )
    expect(result.current.PrizePoolContractAddress).toBe(
      addressJson['31337'].contracts.PrizePoolContractAddress,
    )
  })

  it('chainId=421614 (arbitrumSepolia) 切到 arbitrumSepolia 合约组', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 421614 })
    expect(result.current.chainName).toBe('arbitrumSepolia')
  })

  it('getApproveSpender: GLC → PrizePool', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.getApproveSpender('GLC')).toBe(
      addressJson['31337'].contracts.PrizePoolContractAddress,
    )
  })

  it('getApproveSpender: 非 GLC 的 ERC20 (USDC) → GreatCoin', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.getApproveSpender('USDC')).toBe(
      addressJson['31337'].contracts.GreatCoinContractAddress,
    )
  })

  it('getScratchCardApproveSpender: GLC → ScratchCard PrizePool (不是彩票池)', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    const c = addressJson['31337'].contracts
    expect(result.current.getScratchCardApproveSpender('GLC')).toBe(c.ScratchCardPrizePoolContractAddress)
    // 回归守卫:刮刮卡 GLC spender 绝不能是彩票池
    expect(result.current.getScratchCardApproveSpender('GLC')).not.toBe(c.PrizePoolContractAddress)
  })

  it('getScratchCardApproveSpender: 外币 (USDC) → GreatCoin (与彩票场景一致)', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.getScratchCardApproveSpender('USDC')).toBe(
      addressJson['31337'].contracts.GreatCoinContractAddress,
    )
  })

  it('getTokenDecimals: USDC=6 / GLC=18', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    const usdc = addressJson['31337'].payToken.USDC
    expect(result.current.getTokenDecimals(usdc)).toBe(6)
    const glc = addressJson['31337'].contracts.GreatCoinContractAddress
    expect(result.current.getTokenDecimals(glc)).toBe(18)
  })

  it('hardhat 上 USDC 的 isPermit 仍为 true', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.CoinList.USDC.isPermit).toBe(true)
  })

  it('未配置的 chainId（如 1）走 EMPTY_PACKAGE，hook 不抛错', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 1 })
    expect(result.current.chainName).toBeUndefined()
    expect(result.current.GreatLottoContractAddress).toBeUndefined()
    expect(result.current.entropyAddress).toBe('')
    expect(result.current.entropyProvider).toBe('')
    expect(result.current.payToken).toEqual({})
  })

  it('arbitrumSepolia 桶：ScratchCard 已部署（合约地址 + entropy 均填入）', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 421614 })
    const c = addressJson['421614'].contracts
    expect(result.current.ScratchCardContractAddress).toBe(c.ScratchCardContractAddress)
    expect(result.current.ScratchCardNFTContractAddress).toBe(c.ScratchCardNFTContractAddress)
    expect(result.current.ScratchCardContractAddress).toMatch(/^0x[0-9a-fA-F]{40}$/)
    expect(result.current.ScratchCardNFTContractAddress).toMatch(/^0x[0-9a-fA-F]{40}$/)
    expect(result.current.entropyAddress).toBe(addressJson['421614'].entropy.entropyAddress)
    expect(result.current.entropyProvider).toBe(addressJson['421614'].entropy.entropyProvider)
  })

  it('arbitrumSepolia 桶下 getApproveSpender / getTokenName 不抛错', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 421614 })
    expect(() => result.current.getApproveSpender('USDC')).not.toThrow()
    expect(() => result.current.getApproveSpender('GLC')).not.toThrow()
    expect(() => result.current.getScratchCardApproveSpender('GLC')).not.toThrow()
    expect(() => result.current.getScratchCardApproveSpender('USDC')).not.toThrow()
    expect(() => result.current.getTokenName('0x0000000000000000000000000000000000000001')).not.toThrow()
  })

  it('hardhat 桶导出 ScratchCard 字段（本地已部署，应为有效地址）', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.ScratchCardContractAddress).toMatch(/^0x[0-9a-fA-F]{40}$/)
    expect(result.current.ScratchCardNFTContractAddress).toMatch(/^0x[0-9a-fA-F]{40}$/)
  })
})
