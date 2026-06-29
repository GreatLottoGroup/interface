import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock wagmi/actions' getTransactionReceipt; we drive logs directly.
const getTransactionReceiptMock = vi.fn()
vi.mock('wagmi/actions', () => ({
    getTransactionReceipt: (...a) => getTransactionReceiptMock(...a),
}))

// Mock viem's decodeEventLog so we control attribution without real ABI encoding.
const decodeEventLogMock = vi.fn()
vi.mock('viem', () => ({
    decodeEventLog: (...a) => decodeEventLogMock(...a),
}))

import { decodeRequestedEvent, persistPendingFromReceipt } from '../drawReceipt'

beforeEach(() => {
    getTransactionReceiptMock.mockReset()
    decodeEventLogMock.mockReset()
    vi.restoreAllMocks()
})

describe('decodeRequestedEvent (scratchcard)', () => {
    it('decodes ScratchCardDrawRequested → seq/tokenId/quantity/blockNumber', async () => {
        getTransactionReceiptMock.mockResolvedValue({ blockNumber: 4242n, logs: [{ data: '0x', topics: [] }] })
        decodeEventLogMock.mockReturnValue({
            eventName: 'ScratchCardDrawRequested',
            args: { sequenceNumber: 77n, tokenId: 9n, quantity: 3n },
        })

        const out = await decodeRequestedEvent({ config: {}, txHash: '0xabc' })
        expect(out).toEqual({ seq: '77', tokenId: '9', quantity: 3, blockNumber: 4242, txHash: '0xabc' })
        expect(decodeEventLogMock).toHaveBeenCalledWith(
            expect.objectContaining({ eventName: 'ScratchCardDrawRequested' }),
        )
    })

    it('keeps scanning past logs that decode to a different event', async () => {
        getTransactionReceiptMock.mockResolvedValue({
            blockNumber: 5n,
            logs: [{ data: '0x', topics: [] }, { data: '0x', topics: [] }],
        })
        decodeEventLogMock
            .mockReturnValueOnce({ eventName: 'SomethingElse', args: {} })
            .mockReturnValueOnce({ eventName: 'ScratchCardDrawRequested', args: { sequenceNumber: 1n, tokenId: 2n, quantity: 1n } })

        const out = await decodeRequestedEvent({ config: {}, txHash: '0xfeed' })
        expect(out.seq).toBe('1')
        expect(out.tokenId).toBe('2')
    })

    it('falls back to String() when args lack .toString and uses quantity default 0', async () => {
        // sequenceNumber as a primitive number has .toString, but exercise the ?? 0 quantity branch
        getTransactionReceiptMock.mockResolvedValue({ blockNumber: null, logs: [{ data: '0x', topics: [] }] })
        decodeEventLogMock.mockReturnValue({
            eventName: 'ScratchCardDrawRequested',
            args: { sequenceNumber: 12n, tokenId: 8n }, // no quantity
        })
        const out = await decodeRequestedEvent({ config: {}, txHash: '0x1' })
        expect(out.quantity).toBe(0)
        expect(out.blockNumber).toBeUndefined()
    })

    it('returns null when no matching event in any log', async () => {
        getTransactionReceiptMock.mockResolvedValue({ blockNumber: 1n, logs: [{ data: '0x', topics: [] }] })
        decodeEventLogMock.mockImplementation(() => { throw new Error('no match') })
        const out = await decodeRequestedEvent({ config: {}, txHash: '0xabc' })
        expect(out).toBeNull()
    })

    it('returns null when receipt has no logs', async () => {
        getTransactionReceiptMock.mockResolvedValue({ blockNumber: 1n, logs: [] })
        const out = await decodeRequestedEvent({ config: {}, txHash: '0xabc' })
        expect(out).toBeNull()
    })
})

describe('persistPendingFromReceipt (scratchcard)', () => {
    it('builds the entry, snapshots coin, and calls addPending', async () => {
        getTransactionReceiptMock.mockResolvedValue({ blockNumber: 10n, logs: [{ data: '0x', topics: [] }] })
        decodeEventLogMock.mockReturnValue({
            eventName: 'ScratchCardDrawRequested',
            args: { sequenceNumber: 5n, tokenId: 3n, quantity: 2n },
        })
        const addPending = vi.fn()

        const entry = await persistPendingFromReceipt({
            config: {}, txHash: '0xdef', addPending, kind: 'buyAndDraw',
            paidFeeWei: 12345n,
            coin: { payToken: '0xtoken', decimals: 6, name: 'USDC' },
        })

        expect(entry).toMatchObject({
            seq: '5',
            tokenId: '3',
            quantity: 2,
            kind: 'buyAndDraw',
            txHash: '0xdef',
            blockNumber: 10,
            feeWei: '12345',
            payToken: '0xtoken',
            decimals: 6,
            coinName: 'USDC',
            userRandomNumber: '',
        })
        expect(typeof entry.requestedAt).toBe('number')
        expect(addPending).toHaveBeenCalledWith(entry)
    })

    it('uses fallbackTokenId / fallbackQuantity when decoded values are absent', async () => {
        getTransactionReceiptMock.mockResolvedValue({ blockNumber: 7n, logs: [{ data: '0x', topics: [] }] })
        // tokenId missing entirely (undefined → String(undefined)='undefined' is truthy,
        // so to exercise the fallback we must make decoded.tokenId an empty string and
        // quantity falsy). decodeRequestedEvent yields tokenId via ?.toString(); a null
        // tokenId → String(null)='null'. The real fallback path fires when the event
        // carries an empty seq/qty. Drive quantity 0 → Number(0)=0 falsy → fallbackQuantity.
        decodeEventLogMock.mockReturnValue({
            eventName: 'ScratchCardDrawRequested',
            args: { sequenceNumber: 9n, tokenId: '', quantity: 0n },
        })
        const addPending = vi.fn()

        const entry = await persistPendingFromReceipt({
            config: {}, txHash: '0x111', addPending, kind: 'draw',
            fallbackTokenId: 42, fallbackQuantity: 4,
        })

        expect(entry.tokenId).toBe('42')
        expect(entry.quantity).toBe(4)
        // no coin / no paidFee → nullable fields default
        expect(entry.payToken).toBeNull()
        expect(entry.decimals).toBeNull()
        expect(entry.coinName).toBeNull()
        expect(entry.feeWei).toBeUndefined()
    })

    it('returns null and does not persist when the request event is missing', async () => {
        getTransactionReceiptMock.mockResolvedValue({ blockNumber: 1n, logs: [] })
        const addPending = vi.fn()
        const entry = await persistPendingFromReceipt({ config: {}, txHash: '0x0', addPending })
        expect(entry).toBeNull()
        expect(addPending).not.toHaveBeenCalled()
    })

    it('swallows errors (returns null) when receipt fetch throws', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        getTransactionReceiptMock.mockRejectedValue(new Error('rpc down'))
        const addPending = vi.fn()
        const entry = await persistPendingFromReceipt({ config: {}, txHash: '0x0', addPending })
        expect(entry).toBeNull()
        expect(addPending).not.toHaveBeenCalled()
        expect(warn).toHaveBeenCalled()
    })
})
