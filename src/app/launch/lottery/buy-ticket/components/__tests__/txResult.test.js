import { describe, it, expect } from 'vitest'

import { txHashOf, isTxSuccess } from '../txResult'

// Regression for the "success toast fires but nothing hit the chain" bug: write hooks
// (issueScratchCard / buyScratchCard / issueTicket) return a [tx, status, meta?] tuple, and
// useWrite returns [undefined, undefined] when the simulate/write fails. payExecute used to
// return that tuple verbatim, so a page's `if (tx)` saw a truthy array and reported success for
// a transaction that never happened. txHashOf/isTxSuccess are what payExecute now gates on.
describe('txResult — tx-hash extraction from a write hook tuple', () => {
    it('a failed write ([undefined, undefined]) is NOT a success', () => {
        expect(txHashOf([undefined, undefined])).toBeUndefined()
        expect(isTxSuccess([undefined, undefined])).toBe(false)
    })

    it('a successful write ([tx, "success"]) yields the tx hash and is a success', () => {
        expect(txHashOf(['0xabc', 'success'])).toBe('0xabc')
        expect(isTxSuccess(['0xabc', 'success'])).toBe(true)
    })

    it('a three-element draw tuple ([tx, status, meta]) unwraps to the tx hash', () => {
        expect(txHashOf(['0xdef', 'success', { userRandomNumber: '0x1' }])).toBe('0xdef')
        expect(isTxSuccess(['0xdef', 'success', {}])).toBe(true)
    })

    it('a bare falsy result (permit cancelled → false) is NOT a success', () => {
        expect(txHashOf(false)).toBe(false)
        expect(isTxSuccess(false)).toBe(false)
        expect(isTxSuccess(undefined)).toBe(false)
    })

    it('a bare tx hash string (non-tuple) passes through', () => {
        expect(txHashOf('0xraw')).toBe('0xraw')
        expect(isTxSuccess('0xraw')).toBe(true)
    })
})
