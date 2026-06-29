import { describe, it, expect } from 'vitest'
import { renderHookWithProviders } from '../../../../../test/renderWithProviders'
import useDeadline from '../deadline'
import { PerBlockTime } from '../globalVars'

describe('useDeadline.getDeadline', () => {
    it('hardhat (31337) returns the sentinel far-future value 10**16', async () => {
        const { result } = renderHookWithProviders(() => useDeadline(), { chainId: 31337 })
        const d = await result.current.getDeadline()
        expect(d).toBe(BigInt(10 ** 16))
    })

    it('non-hardhat chain returns now + PerBlockTime*10 seconds', async () => {
        const { result } = renderHookWithProviders(() => useDeadline(), { chainId: 8453 })
        const before = BigInt(Math.floor(Date.now() / 1000))
        const d = await result.current.getDeadline()
        const after = BigInt(Math.floor(Date.now() / 1000))
        const window = PerBlockTime * 10n
        // d ≈ now + 120s; allow a 2s slack for clock drift during the call
        expect(d).toBeGreaterThanOrEqual(before + window - 2n)
        expect(d).toBeLessThanOrEqual(after + window + 2n)
    })
})
