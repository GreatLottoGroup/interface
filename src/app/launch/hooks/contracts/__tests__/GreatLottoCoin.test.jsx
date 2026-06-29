import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'

const writeSpy = vi.fn(async () => ['0xtx', 'success'])
vi.mock('@/launch/hooks/write', () => ({
    default: () => ({ write: writeSpy, error: null, isLoading: false, isSuccess: false, isPending: false, isConfirm: false }),
}))
vi.mock('@/launch/hooks/address', () => ({
    default: () => ({ GreatCoinContractAddress: '0xGLC' }),
}))
// useCoin is exercised separately (coin.test.jsx); stub it so the base hook's own
// withdraw/recover are isolated and the spread is verifiable.
vi.mock('@/launch/hooks/coin', () => ({
    default: () => ({ getBalance: 'GET_BAL', increaseAllowance: 'INC' }),
}))
vi.mock('wagmi', () => ({ useAccount: () => ({ address: '0xacct' }) }))

import useGreatLottoCoin from '../GreatLottoCoin'

beforeEach(() => writeSpy.mockClear())

describe('useGreatLottoCoin (over GreatLottoCoinBase)', () => {
    it('withdraw(token, amount) writes withdraw on the GLC address', async () => {
        const { result } = renderHook(() => useGreatLottoCoin())
        const tx = await result.current.withdraw('0xtok', 100n)
        expect(tx).toBe('0xtx')
        const call = writeSpy.mock.calls[0][0]
        expect(call.functionName).toBe('withdraw')
        expect(call.address).toBe('0xGLC')
        expect(call.args).toEqual(['0xtok', 100n])
    })

    it('recover() writes recover with no args', async () => {
        const { result } = renderHook(() => useGreatLottoCoin())
        await result.current.recover()
        expect(writeSpy.mock.calls[0][0].functionName).toBe('recover')
        expect(writeSpy.mock.calls[0][0].args).toBeUndefined()
    })

    it('spreads the useCoin surface (getBalance / increaseAllowance) through', () => {
        const { result } = renderHook(() => useGreatLottoCoin())
        expect(result.current.getBalance).toBe('GET_BAL')
        expect(result.current.increaseAllowance).toBe('INC')
    })
})
