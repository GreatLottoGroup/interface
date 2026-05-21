import { describe, it, expect } from 'vitest'
import { BaseError, ContractFunctionRevertedError } from 'viem'
import {
  F,
  C,
  shortAddress,
  formatAmount,
  parseAmount,
  isOwner,
  getBlockTime,
  errorHandle,
  BlockPeriods,
  PerBlockTime,
  GreatCoinDecimals,
  CoinList,
  getCoinListByIsEth,
} from '../globalVars'

describe('F(n) 阶乘', () => {
  it('F(0) === 1n（边界）', () => expect(F(0n)).toBe(1n))
  it('F(1) === 1n', () => expect(F(1n)).toBe(1n))
  it('F(5) === 120n', () => expect(F(5n)).toBe(120n))
  it('F 支持 bigint 大数', () => {
    expect(F(20n)).toBe(2432902008176640000n)
  })
})

describe('C(n,m) 组合数', () => {
  it('C(5,2) === 10n', () => expect(C(5n, 2n)).toBe(10n))
  it('C(46,6) === 9366819n（蓝球总组合）', () => {
    expect(C(46, 6)).toBe(9366819n)
  })
  it('n < m 时返回 0n（防御）', () => {
    expect(C(2, 5)).toBe(0n)
  })
  it('接受 number 入参，自动转 bigint', () => {
    expect(C(5, 2)).toBe(10n)
  })
})

describe('shortAddress', () => {
  it('返回 0x1234...abcd 形式', () => {
    expect(shortAddress('0x1234567890abcdef1234567890ABCDEF12345678')).toBe('0x1234...5678')
  })
  it('null/undefined 返回空字符串（防御）', () => {
    expect(shortAddress(null)).toBe('')
    expect(shortAddress(undefined)).toBe('')
    expect(shortAddress('')).toBe('')
  })
})

describe('formatAmount / parseAmount', () => {
  it('formatAmount 默认 GLC decimals=18', () => {
    expect(formatAmount(10n ** 18n)).toBe('1')
    expect(GreatCoinDecimals).toBe(18)
  })
  it('formatAmount 显式 USDT decimals=6', () => {
    expect(formatAmount(1_000_000n, 6)).toBe('1')
  })
  it('formatAmount 0 / undefined 返回 "0"', () => {
    expect(formatAmount(0n)).toBe('0')
    expect(formatAmount(undefined)).toBe('0')
  })

  it('parseAmount 默认 GLC decimals=18', () => {
    expect(parseAmount('1')).toBe(10n ** 18n)
  })
  it('parseAmount USDT decimals=6', () => {
    expect(parseAmount('1', 6)).toBe(1_000_000n)
  })
  it('parseAmount 0 / undefined 返回 0n', () => {
    expect(parseAmount(0)).toBe(0n)
    expect(parseAmount(undefined)).toBe(0n)
  })

  it('format / parse 互逆（GLC 18）', () => {
    const raw = 12_345_678_900_000_000_000n
    expect(parseAmount(formatAmount(raw))).toBe(raw)
  })
})

describe('isOwner', () => {
  const owner = '0xC691F40E4c6eF5B44FA654AB1b5D4e33c880f174'
  it('大小写不敏感匹配 OwnerAddress', () => {
    expect(isOwner(owner)).toBe(true)
    expect(isOwner(owner.toLowerCase())).toBe(true)
  })
  it('其他地址返回 false', () => {
    expect(isOwner('0x0000000000000000000000000000000000000001')).toBe(false)
  })
})

describe('getBlockTime', () => {
  it('在窗口内（blockNumber >= current - 30）返回毫秒时间戳', () => {
    const currentBlock = { number: 100n, timestamp: 1_700_000_000n }
    // 未来 5 个区块 → +60s
    expect(getBlockTime(105n, currentBlock)).toBe(Number(1_700_000_060n) * 1000)
  })
  it('窗口外返回 0', () => {
    const currentBlock = { number: 100n, timestamp: 1_700_000_000n }
    // 早于窗口 (100 - 30 = 70)
    expect(getBlockTime(50n, currentBlock)).toBe(0)
  })
  it('blockNumber 为 0 返回 0（防御）', () => {
    expect(getBlockTime(0n, { number: 100n, timestamp: 1n })).toBe(0)
  })
  it('支持 number 入参', () => {
    const currentBlock = { number: 100n, timestamp: 1_700_000_000n }
    expect(getBlockTime(100, currentBlock)).toBe(Number(1_700_000_000n) * 1000)
  })
})

describe('errorHandle (viem 错误归一化)', () => {
  it('普通 Error 原样返回', () => {
    const err = new Error('plain')
    expect(errorHandle(err)).toBe(err)
  })
  it('ContractFunctionRevertedError 归一化为可读字符串', () => {
    const reverted = new ContractFunctionRevertedError({
      abi: [],
      data: undefined,
      message: 'reverted',
    })
    const wrapped = new BaseError('outer', { cause: reverted })
    const out = errorHandle(wrapped)
    expect(typeof out).toBe('string')
    expect(out).toContain('ContractFunctionRevertedError')
  })
})

describe('CoinList / getCoinListByIsEth', () => {
  it('GLC / DAI / USDC 标记为 permit', () => {
    expect(CoinList.GLC.isPermit).toBe(true)
    expect(CoinList.DAI.isPermit).toBe(true)
    expect(CoinList.USDC.isPermit).toBe(true)
  })
  it('USDT 不支持 permit', () => {
    expect(CoinList.USDT.isPermit).toBeFalsy()
  })
  it('GLETH / WETH 标记为 isEth', () => {
    expect(CoinList.GLETH.isEth).toBe(true)
    expect(CoinList.WETH.isEth).toBe(true)
  })
  it('getCoinListByIsEth(true) 仅返回 ETH 系', () => {
    const list = getCoinListByIsEth(true, CoinList)
    expect(list).toEqual(expect.arrayContaining(['GLETH', 'WETH']))
    expect(list).not.toContain('USDT')
    expect(list).not.toContain('GLC')
  })
  it('getCoinListByIsEth(false) 仅返回非 ETH 系', () => {
    const list = getCoinListByIsEth(false, CoinList)
    expect(list).toEqual(expect.arrayContaining(['GLC', 'DAI', 'USDC', 'USDT']))
    expect(list).not.toContain('GLETH')
    expect(list).not.toContain('WETH')
  })
})

describe('链端常量哨兵', () => {
  it('与合约约定的常量未被意外修改', () => {
    expect(BlockPeriods).toBe(30n)
    expect(PerBlockTime).toBe(12n)
    expect(GreatCoinDecimals).toBe(18)
  })
})
