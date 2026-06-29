import { describe, it, expect } from 'vitest'
import {
  BaseError,
  CallExecutionError,
  ContractFunctionExecutionError,
} from 'viem'
import {
  getTxUrl,
  getAddressUrl,
  getNftMarketplaceUrl,
  errorHandle,
  blockExplorers,
} from '../globalVars'

describe('getTxUrl', () => {
  it('builds an explorer tx URL for known chains', () => {
    expect(getTxUrl(8453, '0xhash')).toBe('https://basescan.org/tx/0xhash')
    expect(getTxUrl(42161, '0xhash')).toBe('https://arbiscan.io/tx/0xhash')
    expect(getTxUrl(421614, '0xh')).toBe('https://sepolia.arbiscan.io/tx/0xh')
    expect(getTxUrl(84532, '0xh')).toBe('https://sepolia.basescan.org/tx/0xh')
  })
  it('returns "" for local (31337, no explorer)', () => {
    expect(getTxUrl(31337, '0xhash')).toBe('')
  })
  it('returns "" for unknown chainId', () => {
    expect(getTxUrl(999, '0xhash')).toBe('')
  })
})

describe('getAddressUrl', () => {
  it('builds an explorer address URL for known chains', () => {
    expect(getAddressUrl(8453, '0xabc')).toBe('https://basescan.org/address/0xabc')
  })
  it('returns "" for local + unknown chains', () => {
    expect(getAddressUrl(31337, '0xabc')).toBe('')
    expect(getAddressUrl(1, '0xabc')).toBe('')
  })
})

describe('getNftMarketplaceUrl', () => {
  it('mainnet chains use opensea.io', () => {
    expect(getNftMarketplaceUrl(42161, '0xnft', '7')).toBe('https://opensea.io/assets/arbitrum/0xnft/7')
    expect(getNftMarketplaceUrl(8453, '0xnft', '7')).toBe('https://opensea.io/assets/base/0xnft/7')
  })
  it('testnet chains use testnets.opensea.io', () => {
    expect(getNftMarketplaceUrl(421614, '0xnft', '1')).toBe('https://testnets.opensea.io/assets/arbitrum_sepolia/0xnft/1')
    expect(getNftMarketplaceUrl(84532, '0xnft', '1')).toBe('https://testnets.opensea.io/assets/base_sepolia/0xnft/1')
  })
  it('returns "" for chains without an OpenSea path (e.g. local)', () => {
    expect(getNftMarketplaceUrl(31337, '0xnft', '1')).toBe('')
    expect(getNftMarketplaceUrl(1, '0xnft', '1')).toBe('')
  })
})

describe('blockExplorers map sentinel', () => {
  it('only the 4 supported L2s + local placeholder', () => {
    expect(Object.keys(blockExplorers).map(Number).sort((a, b) => a - b)).toEqual([8453, 31337, 42161, 84532, 421614].sort((a, b) => a - b))
    expect(blockExplorers[31337]).toBe('')
  })
})

describe('errorHandle deeper branches', () => {
  it('normalizes a CallExecutionError wrapped in BaseError', () => {
    const call = new CallExecutionError(new BaseError('inner call failure'), {})
    const wrapped = new BaseError('outer', { cause: call })
    const out = errorHandle(wrapped)
    expect(typeof out).toBe('string')
    expect(out.startsWith('CallExecutionError:')).toBe(true)
  })

  it('normalizes a ContractFunctionExecutionError wrapped in BaseError', () => {
    const exec = new ContractFunctionExecutionError(new BaseError('exec failure'), {
      abi: [],
      functionName: 'foo',
    })
    const wrapped = new BaseError('outer', { cause: exec })
    const out = errorHandle(wrapped)
    expect(typeof out).toBe('string')
    expect(out.startsWith('ContractFunctionExecutionError:')).toBe(true)
  })

  it('a BaseError matching none of the subtypes is returned unchanged', () => {
    const bare = new BaseError('nothing matches')
    const out = errorHandle(bare)
    expect(out).toBe(bare)
  })
})
