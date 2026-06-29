import { describe, it, expect, vi, beforeEach } from 'vitest'

const readContract = vi.fn()
const getPublicClient = vi.fn()
vi.mock('wagmi/actions', () => ({
    readContract: (...a) => readContract(...a),
    getPublicClient: (...a) => getPublicClient(...a),
}))

import { readPythCallbackStatus, findFulfilledSeqs } from '../useDrawWatcher'

beforeEach(() => { readContract.mockReset(); getPublicClient.mockReset() })

describe('readPythCallbackStatus', () => {
    it('returns null without querying when entropy is not configured', async () => {
        expect(await readPythCallbackStatus({ config: {}, entropyAddress: '', entropyProvider: '0xp', seq: '1' })).toBeNull()
        expect(await readPythCallbackStatus({ config: {}, entropyAddress: '0xe', entropyProvider: '', seq: '1' })).toBeNull()
        expect(readContract).not.toHaveBeenCalled()
    })

    it('returns the numeric callbackStatus from getRequestV2', async () => {
        readContract.mockResolvedValue({ callbackStatus: 3 })
        const out = await readPythCallbackStatus({ config: {}, entropyAddress: '0xe', entropyProvider: '0xp', seq: '7' })
        expect(out).toBe(3)
        expect(readContract.mock.calls[0][1].functionName).toBe('getRequestV2')
        expect(readContract.mock.calls[0][1].args).toEqual(['0xp', 7n])
    })

    it('returns null when the read throws', async () => {
        readContract.mockRejectedValue(new Error('rpc'))
        expect(await readPythCallbackStatus({ config: {}, entropyAddress: '0xe', entropyProvider: '0xp', seq: '7' })).toBeNull()
    })
})

describe('findFulfilledSeqs', () => {
    const resolved = [
        { seq: '1', blockNumber: 100 },
        { seq: '2', blockNumber: 50 },
    ]

    it('returns an empty Map for no resolved entries (no client call)', async () => {
        const out = await findFulfilledSeqs({ config: {}, chainId: 1, contractAddress: '0xc', resolved: [] })
        expect(out.size).toBe(0)
        expect(getPublicClient).not.toHaveBeenCalled()
    })

    it('returns empty Map when no public client is available', async () => {
        getPublicClient.mockReturnValue(null)
        const out = await findFulfilledSeqs({ config: {}, chainId: 1, contractAddress: '0xc', resolved })
        expect(out.size).toBe(0)
    })

    it('maps seq → { txHash } from RequestFulfilled logs (no bonus event)', async () => {
        const getLogs = vi.fn(async () => [
            { args: { sequenceNumber: 1n }, transactionHash: '0xaaa' },
            { args: { sequenceNumber: 2n }, transactionHash: '0xbbb' },
        ])
        getPublicClient.mockReturnValue({ getLogs })
        const out = await findFulfilledSeqs({ config: {}, chainId: 1, contractAddress: '0xc', resolved })
        expect(out.get('1')).toEqual({ txHash: '0xaaa' })
        expect(out.get('2')).toEqual({ txHash: '0xbbb' })
        // fromBlock = min blockNumber (50)
        expect(getLogs.mock.calls[0][0].fromBlock).toBe(50n)
    })

    it('pairs the product Drawn bonus by tx hash, summing multiple Drawn in one tx', async () => {
        const getLogs = vi.fn()
            .mockResolvedValueOnce([{ args: { sequenceNumber: 1n }, transactionHash: '0xaaa' }]) // RequestFulfilled
            .mockResolvedValueOnce([                                                              // Drawn events
                { args: { bonus: 10n }, transactionHash: '0xaaa' },
                { args: { bonus: 5n }, transactionHash: '0xaaa' },
            ])
        getPublicClient.mockReturnValue({ getLogs })
        const out = await findFulfilledSeqs({
            config: {}, chainId: 1, contractAddress: '0xc', resolved: [{ seq: '1', blockNumber: 100 }],
            bonusEvent: { type: 'event', name: 'Drawn' }, bonusField: 'bonus',
        })
        expect(out.get('1')).toEqual({ txHash: '0xaaa', bonus: '15' })
    })

    it('still returns txHash when the bonus getLogs pass throws', async () => {
        const getLogs = vi.fn()
            .mockResolvedValueOnce([{ args: { sequenceNumber: 1n }, transactionHash: '0xaaa' }])
            .mockRejectedValueOnce(new Error('bonus logs failed'))
        getPublicClient.mockReturnValue({ getLogs })
        const out = await findFulfilledSeqs({
            config: {}, chainId: 1, contractAddress: '0xc', resolved: [{ seq: '1', blockNumber: 100 }],
            bonusEvent: { type: 'event', name: 'Drawn' }, bonusField: 'bonus',
        })
        expect(out.get('1')).toEqual({ txHash: '0xaaa' })
    })

    it('returns empty Map when the primary getLogs throws', async () => {
        getPublicClient.mockReturnValue({ getLogs: vi.fn(async () => { throw new Error('boom') }) })
        const out = await findFulfilledSeqs({ config: {}, chainId: 1, contractAddress: '0xc', resolved })
        expect(out.size).toBe(0)
    })
})
