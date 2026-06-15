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

const ABI = [{ type: 'event', name: 'LottoDrawRequested' }]

beforeEach(() => {
    getTransactionReceiptMock.mockReset()
    decodeEventLogMock.mockReset()
})

describe('decodeRequestedEvent', () => {
    it('extracts seq/tokenId/blockNumber using the parameterized eventName', async () => {
        getTransactionReceiptMock.mockResolvedValue({ blockNumber: 4242n, logs: [{ data: '0x', topics: [] }] })
        decodeEventLogMock.mockReturnValue({ eventName: 'LottoDrawRequested', args: { sequenceNumber: 77n, tokenId: 9n } })

        const out = await decodeRequestedEvent({ config: {}, txHash: '0xabc', abi: ABI, eventName: 'LottoDrawRequested' })
        expect(out).toEqual({ seq: '77', tokenId: '9', quantity: undefined, blockNumber: 4242, txHash: '0xabc' })
        // event name was forwarded to the decoder
        expect(decodeEventLogMock).toHaveBeenCalledWith(expect.objectContaining({ eventName: 'LottoDrawRequested', abi: ABI }))
    })

    it('returns null when the event is not present', async () => {
        getTransactionReceiptMock.mockResolvedValue({ blockNumber: 1n, logs: [{ data: '0x', topics: [] }] })
        decodeEventLogMock.mockImplementation(() => { throw new Error('no match') })
        const out = await decodeRequestedEvent({ config: {}, txHash: '0xabc', abi: ABI, eventName: 'LottoDrawRequested' })
        expect(out).toBeNull()
    })
})

describe('persistPendingFromReceipt', () => {
    it('stores userRandomNumber + entropyProvider on the entry and calls addPending', async () => {
        getTransactionReceiptMock.mockResolvedValue({ blockNumber: 10n, logs: [{ data: '0x', topics: [] }] })
        decodeEventLogMock.mockReturnValue({ eventName: 'LottoDrawRequested', args: { sequenceNumber: 5n, tokenId: 3n } })
        const addPending = vi.fn()

        const entry = await persistPendingFromReceipt({
            config: {}, txHash: '0xdef', abi: ABI, eventName: 'LottoDrawRequested',
            addPending, kind: 'requestDraw',
            userRandomNumber: '0x' + '1'.repeat(64),
            entropyProvider: '0xprovider',
            paidFeeWei: 12345n,
            coin: { payToken: '0xtoken', decimals: 6, name: 'USDC' },
        })

        expect(entry.seq).toBe('5')
        expect(entry.userRandomNumber).toBe('0x' + '1'.repeat(64))
        expect(entry.entropyProvider).toBe('0xprovider')
        expect(entry.feeWei).toBe('12345')
        expect(entry.coinName).toBe('USDC')
        expect(addPending).toHaveBeenCalledWith(entry)
    })

    it('returns null (and does not persist) when event missing', async () => {
        getTransactionReceiptMock.mockResolvedValue({ blockNumber: 1n, logs: [] })
        const addPending = vi.fn()
        const entry = await persistPendingFromReceipt({ config: {}, txHash: '0x0', abi: ABI, eventName: 'LottoDrawRequested', addPending })
        expect(entry).toBeNull()
        expect(addPending).not.toHaveBeenCalled()
    })
})
