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

  it('chainId=11155111 (sepolia) 切到 sepolia 合约组', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 11155111 })
    expect(result.current.chainName).toBe('sepolia')
    expect(result.current.GreatLottoContractAddress).toBe(
      addressJson['11155111'].contracts.GreatLottoContractAddress,
    )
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

  it('sepolia 上 DAI 的 isPermit 被强制为 false（已知链特例）', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 11155111 })
    expect(result.current.CoinList.DAI.isPermit).toBe(false)
  })

  it('hardhat 上 DAI 的 isPermit 仍为 true', () => {
    const { result } = renderHookWithProviders(() => useAddress(), { chainId: 31337 })
    expect(result.current.CoinList.DAI.isPermit).toBe(true)
  })
})
