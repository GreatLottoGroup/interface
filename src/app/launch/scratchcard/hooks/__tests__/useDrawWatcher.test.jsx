import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'

const sharedSpy = vi.fn(() => ({ entries: [], statuses: {}, reload: () => {} }))
vi.mock('@/launch/hooks/useDrawWatcher', () => ({ default: (...a) => sharedSpy(...a) }))
vi.mock('@/launch/hooks/address', () => ({
    default: () => ({
        ScratchCardContractAddress: '0xSCRATCH',
        entropyAddress: '0xentropy',
        entropyProvider: '0xprov',
    }),
}))

import useDrawWatcher, { STORAGE_PREFIX } from '../useDrawWatcher'

beforeEach(() => sharedSpy.mockClear())

describe('scratchcard useDrawWatcher (binding over shared watcher)', () => {
    it('injects the ScratchCard contract + storage bucket + entropy config', () => {
        renderHook(() => useDrawWatcher())
        const arg = sharedSpy.mock.calls[0][0]
        expect(arg.contractAddress).toBe('0xSCRATCH')
        expect(arg.requestFn).toBe('getRequest')
        expect(arg.timeoutFn).toBe('entropyTimeout')
        expect(arg.storagePrefix).toBe(STORAGE_PREFIX)
        expect(arg.entropyAddress).toBe('0xentropy')
        expect(arg.entropyProvider).toBe('0xprov')
        expect(arg.bonusField).toBe('bonus')
        expect(arg.bonusEvent?.name).toBe('ScratchCardDrawn')
    })

    it('forwards caller opts', () => {
        renderHook(() => useDrawWatcher({ pollMs: 1234 }))
        expect(sharedSpy.mock.calls[0][0].pollMs).toBe(1234)
    })

    it('returns the shared watcher result unchanged', () => {
        const { result } = renderHook(() => useDrawWatcher())
        expect(result.current).toEqual(expect.objectContaining({ entries: [], statuses: {} }))
    })
})
