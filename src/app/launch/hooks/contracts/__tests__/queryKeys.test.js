import { describe, it, expect } from 'vitest'
import { readKey, readKeyPrefix } from '../queryKeys'

const ADDR = '0xAbC0000000000000000000000000000000000001'

describe('readKey', () => {
    it('同逻辑读取在不同调用点生成相等 key（结构相等）', () => {
        const a = readKey({ chainId: 31337, address: ADDR, functionName: 'getCardOverview', args: [5n] })
        const b = readKey({ chainId: 31337, address: ADDR, functionName: 'getCardOverview', args: [5n] })
        expect(a).toEqual(b)
    })

    it('bigint 与 number / string 同值归一为同一 key', () => {
        const big = readKey({ chainId: 31337, address: ADDR, functionName: 'getCardOverview', args: [5n] })
        const num = readKey({ chainId: 31337, address: ADDR, functionName: 'getCardOverview', args: [5] })
        const str = readKey({ chainId: 31337, address: ADDR, functionName: 'getCardOverview', args: ['5'] })
        expect(num).toEqual(big)
        expect(str).toEqual(big)
    })

    it('地址大小写归一（checksum vs lowercase 命中同一 key）', () => {
        const upper = readKey({ chainId: 31337, address: ADDR, functionName: 'balanceOf', args: [] })
        const lower = readKey({ chainId: 31337, address: ADDR.toLowerCase(), functionName: 'balanceOf', args: [] })
        expect(upper).toEqual(lower)
    })

    it('不同 args 产生不同 key', () => {
        const five = readKey({ chainId: 31337, address: ADDR, functionName: 'getCardOverview', args: [5n] })
        const six = readKey({ chainId: 31337, address: ADDR, functionName: 'getCardOverview', args: [6n] })
        expect(five).not.toEqual(six)
    })

    it('不同 functionName / address / chainId 产生不同 key', () => {
        const base = readKey({ chainId: 31337, address: ADDR, functionName: 'a', args: [] })
        expect(readKey({ chainId: 31337, address: ADDR, functionName: 'b', args: [] })).not.toEqual(base)
        expect(readKey({ chainId: 42161, address: ADDR, functionName: 'a', args: [] })).not.toEqual(base)
        expect(readKey({ chainId: 31337, address: '0xdead000000000000000000000000000000000000', functionName: 'a', args: [] })).not.toEqual(base)
    })

    it('归一嵌套 bigint（数组 / 结构体 args）', () => {
        const a = readKey({ chainId: 31337, address: ADDR, functionName: 'batch', args: [[1n, 2n]] })
        const b = readKey({ chainId: 31337, address: ADDR, functionName: 'batch', args: [['1', '2']] })
        expect(a).toEqual(b)
    })

    it('缺省 args 等价于空数组', () => {
        const omitted = readKey({ chainId: 31337, address: ADDR, functionName: 'totalSupply' })
        const empty = readKey({ chainId: 31337, address: ADDR, functionName: 'totalSupply', args: [] })
        expect(omitted).toEqual(empty)
    })
})

describe('readKeyPrefix', () => {
    it('functionName 前缀是对应 readKey 的前缀（能 prefix-match 任意 args）', () => {
        const prefix = readKeyPrefix({ chainId: 31337, address: ADDR, functionName: 'getCardOverview' })
        const full = readKey({ chainId: 31337, address: ADDR, functionName: 'getCardOverview', args: [5n] })
        expect(full.slice(0, prefix.length)).toEqual(prefix)
    })

    it('仅 address 前缀匹配该合约全部读取', () => {
        const prefix = readKeyPrefix({ chainId: 31337, address: ADDR })
        const a = readKey({ chainId: 31337, address: ADDR, functionName: 'x', args: [] })
        const b = readKey({ chainId: 31337, address: ADDR, functionName: 'y', args: [1n] })
        expect(a.slice(0, prefix.length)).toEqual(prefix)
        expect(b.slice(0, prefix.length)).toEqual(prefix)
    })

    it('functionName 无 address 时报错（防止生成会误伤其它合约的前缀）', () => {
        expect(() => readKeyPrefix({ chainId: 31337, functionName: 'x' })).toThrow()
    })
})
