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
    // address.json 中该桶在 M1 阶段尚未填入真实合约地址；仅校验 chainName 解析正确
  })

  it('getApproveSpender: GLC → PrizePool', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.getApproveSpender('GLC')).toBe(
      addressJson['31337'].contracts.PrizePoolContractAddress,
    )
  })

  it('getApproveSpender: WETH → GreatEth (用于包装 ETH)', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.getApproveSpender('WETH')).toBe(
      addressJson['31337'].contracts.GreatEthContractAddress,
    )
  })

  it('getApproveSpender: 普通 ERC20 (USDT) → GreatCoin', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.getApproveSpender('USDT')).toBe(
      addressJson['31337'].contracts.GreatCoinContractAddress,
    )
  })

  it('getIsEthCoin: GLETH/WETH 为 true，其它为 false', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.getIsEthCoin('GLETH')).toBe(true)
    expect(result.current.getIsEthCoin('WETH')).toBe(true)
    expect(result.current.getIsEthCoin('GLC')).toBe(false)
    expect(result.current.getIsEthCoin('USDT')).toBe(false)
  })

  it('getTokenDecimals: USDT=6 / GLC=18', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    const usdt = addressJson['31337'].payToken.USDT
    expect(result.current.getTokenDecimals(usdt)).toBe(6)
    const glc = addressJson['31337'].contracts.GreatCoinContractAddress
    expect(result.current.getTokenDecimals(glc)).toBe(18)
  })

  it('hardhat 上 DAI 的 isPermit 仍为 true', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.CoinList.DAI.isPermit).toBe(true)
  })

  it('未配置的 chainId（如 1）走 EMPTY_PACKAGE，hook 不抛错', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 1 })
    expect(result.current.chainName).toBeUndefined()
    expect(result.current.GreatLottoContractAddress).toBeUndefined()
    expect(result.current.entropyAddress).toBe('')
    expect(result.current.entropyProvider).toBe('')
    expect(result.current.payToken).toEqual({})
  })

  it('arbitrumSepolia 桶（地址全空）下导出 entropy / ScratchCard 字段为空字符串', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 421614 })
    expect(result.current.ScratchCardContractAddress).toBe('')
    expect(result.current.ScratchCardNFTContractAddress).toBe('')
    expect(result.current.entropyAddress).toBe('')
    expect(result.current.entropyProvider).toBe('')
  })

  it('空地址桶下 getApproveSpender / getTokenName / getIsEthCoin 不抛错', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 421614 })
    expect(() => result.current.getApproveSpender('USDT')).not.toThrow()
    expect(() => result.current.getApproveSpender('GLC')).not.toThrow()
    expect(() => result.current.getTokenName('0x0000000000000000000000000000000000000001')).not.toThrow()
    expect(result.current.getIsEthCoin('USDT')).toBe(false)
    expect(result.current.getIsEthCoin('GLETH')).toBe(true)
  })

  it('hardhat 桶导出新增的 ScratchCard 字段（M1 阶段为空字符串占位）', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.ScratchCardContractAddress).toBe('')
    expect(result.current.ScratchCardNFTContractAddress).toBe('')
  })
})
