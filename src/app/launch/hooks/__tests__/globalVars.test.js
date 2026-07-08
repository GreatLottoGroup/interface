import { describe, it, expect } from 'vitest'
import { BaseError, ContractFunctionRevertedError } from 'viem'
import {
  F,
  C,
  shortAddress,
  formatAmount,
  parseAmount,
  formatWholeToken,
  isOwner,
  errorHandle,
  PerBlockTime,
  GreatCoinDecimals,
  CoinList,
  ScratchCardPayCoins,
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
  it('formatAmount 显式 USDC decimals=6', () => {
    expect(formatAmount(1_000_000n, 6)).toBe('1')
  })
  it('formatAmount 0 / undefined 返回 "0"', () => {
    expect(formatAmount(0n)).toBe('0')
    expect(formatAmount(undefined)).toBe('0')
  })

  it('parseAmount 默认 GLC decimals=18', () => {
    expect(parseAmount('1')).toBe(10n ** 18n)
  })
  it('parseAmount USDC decimals=6', () => {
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

describe('formatWholeToken（整数 token 面额显示，非 wei）', () => {
  // 回归：card.price / 奖档奖金 / topPrize / EV 在链上以「整数 token 张数」存储（合约在
  // 支付时经 getAmount 乘 10**decimals），并非 wei。历史上 manage/explore/my-cards 误用
  // formatAmount（除 10**decimals）显示这些整数值，把面额 10 渲成 "0.00000000000000001" 尘埃。
  it('整数原样显示，不做 decimals 缩放', () => {
    expect(formatWholeToken(10n)).toBe('10')
    expect(formatWholeToken(100n)).toBe('100')
    expect(formatWholeToken(11000n)).toBe('11000')
  })
  it('接受 number / string 入参', () => {
    expect(formatWholeToken(13)).toBe('13')
    expect(formatWholeToken('77')).toBe('77')
  })
  it('0 显示 "0"，null/undefined 显示 "—"', () => {
    expect(formatWholeToken(0n)).toBe('0')
    expect(formatWholeToken(null)).toBe('—')
    expect(formatWholeToken(undefined)).toBe('—')
  })
  it('与 wei 版 formatAmount 结果截然不同（尘埃 bug 的判据）', () => {
    // 面额 10：整数版 "10"，wei 版把它当 wei 除以 1e18 → 尘埃，两者绝不相等。
    expect(formatWholeToken(10n)).toBe('10')
    expect(formatAmount(10n, 18)).not.toBe('10')
    expect(formatAmount(10n, 18)).toContain('0.0000')
  })
})

describe('isOwner', () => {
  const owner = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266'
  it('大小写不敏感匹配 OwnerAddress', () => {
    expect(isOwner(owner)).toBe(true)
    expect(isOwner(owner.toLowerCase())).toBe(true)
  })
  it('其他地址返回 false', () => {
    expect(isOwner('0x0000000000000000000000000000000000000001')).toBe(false)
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

describe('CoinList', () => {
  it('CoinList 全局只收窄到 GLC + USDC（USDT/DAI/GLETH/WETH 已下线）', () => {
    expect(Object.keys(CoinList).sort()).toEqual(['GLC', 'USDC'])
  })
  it('GLC / USDC 均标记为 permit', () => {
    expect(CoinList.GLC.isPermit).toBe(true)
    expect(CoinList.USDC.isPermit).toBe(true)
  })
  it('USDC decimals=6', () => {
    expect(CoinList.USDC.decimals).toBe(6)
  })
  it('已无 ETH 系币：CoinList 不含任何 ETH 轨代币', () => {
    for (const dropped of ['GLETH', 'WETH', 'USDT', 'DAI']) {
      expect(Object.keys(CoinList)).not.toContain(dropped)
    }
  })
})

describe('ScratchCardPayCoins（刮刮卡购买/发行支付币）', () => {
  // 回归：历史上该常量按 __E2E_ADDRESSES__ 分叉（E2E=['USDC','GLC']，生产=['USDC']），
  // 导致生产购买页只显示 USDC，而 E2E 用例（07）跑在放开 GLC 的分支上、无法召回该差异。
  // 现统一为两币，与全局 CoinList / 彩票购买 / 刮刮卡发行页一致，且不随环境分叉。
  it('恒含 GLC + USDC 两币（不因 __E2E_ADDRESSES__ 分叉）', () => {
    expect([...ScratchCardPayCoins].sort()).toEqual(['GLC', 'USDC'])
  })
  it('与全局 CoinList 的可选币集合一致', () => {
    expect([...ScratchCardPayCoins].sort()).toEqual(Object.keys(CoinList).sort())
  })
})

describe('链端常量哨兵', () => {
  it('与合约约定的常量未被意外修改', () => {
    expect(PerBlockTime).toBe(12n)
    expect(GreatCoinDecimals).toBe(18)
  })
})
