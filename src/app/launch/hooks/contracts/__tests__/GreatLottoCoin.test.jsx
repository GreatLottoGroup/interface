import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'

const writeSpy = vi.fn(async () => ['0xtx', 'success'])
vi.mock('@/launch/hooks/write', () => ({
    default: () => ({ write: writeSpy, error: null, isLoading: false, isSuccess: false, isPending: false, isConfirm: false }),
}))
// useCoin is exercised separately (coin.test.jsx); stub it so this hook's own
// withdraw/recover are isolated and the spread is verifiable.
vi.mock('@/launch/hooks/coin', () => ({
    default: () => ({ getBalance: 'GET_BAL', increaseAllowance: 'INC' }),
}))
vi.mock('wagmi', () => ({ useAccount: () => ({ address: '0xacct' }) }))

import useGreatLottoCoin from '../GreatLottoCoin'

beforeEach(() => writeSpy.mockClear())

describe('useGreatLottoCoin', () => {
    it('withdraw(token, amount) writes withdraw on the given coin address', async () => {
        const { result } = renderHook(() => useGreatLottoCoin('0xGLC'))
        const tx = await result.current.withdraw('0xtok', 100n)
        expect(tx).toBe('0xtx')
        const call = writeSpy.mock.calls[0][0]
        expect(call.functionName).toBe('withdraw')
        expect(call.address).toBe('0xGLC')
        expect(call.account).toBe('0xacct')
        expect(call.args).toEqual(['0xtok', 100n])
    })

    it('recover() writes recover with no args on the given coin address', async () => {
        const { result } = renderHook(() => useGreatLottoCoin('0xGLC'))
        await result.current.recover()
        const call = writeSpy.mock.calls[0][0]
        expect(call.functionName).toBe('recover')
        expect(call.address).toBe('0xGLC')
        expect(call.args).toBeUndefined()
    })

    it('spreads the useCoin surface (getBalance / increaseAllowance) through', () => {
        const { result } = renderHook(() => useGreatLottoCoin('0xGLC'))
        expect(result.current.getBalance).toBe('GET_BAL')
        expect(result.current.increaseAllowance).toBe('INC')
    })
})
