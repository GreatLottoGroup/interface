import { getTransactionReceipt } from 'wagmi/actions'
import { decodeEventLog } from 'viem'

/**
 * Product-agnostic decode of the "draw requested" event from a tx receipt to
 * extract `sequenceNumber` (and the request blockNumber, used as `fromBlock`
 * when later querying terminal-state events).
 *
 * The ABI and event name are parameterized so the same helper serves both
 * products:
 *   - scratchcard: abi=ScratchCard.json, eventName='ScratchCardDrawRequested'
 *   - lottery:     abi=GreatLotto.json,  eventName='LottoDrawRequested'
 *
 * Returns the parsed entry on success, or `null` if the event isn't found.
 */
export async function decodeRequestedEvent({ config, txHash, abi, eventName }) {
    const receipt = await getTransactionReceipt(config, { hash: txHash })
    for (const log of receipt.logs) {
        try {
            const decoded = decodeEventLog({
                abi,
                data: log.data,
                topics: log.topics,
                eventName,
                strict: false,
            })
            if (decoded?.eventName === eventName && decoded.args) {
                const args = decoded.args
                return {
                    seq: args.sequenceNumber?.toString?.() ?? String(args.sequenceNumber),
                    tokenId: args.tokenId?.toString?.() ?? String(args.tokenId),
                    quantity: args.quantity != null ? Number(args.quantity) : undefined,
                    blockNumber: receipt.blockNumber != null ? Number(receipt.blockNumber) : undefined,
                    txHash,
                }
            }
        } catch { /* not the event we want, keep scanning */ }
    }
    return null
}

/**
 * Decode + persist a pending draw entry via an injected `addPending` callback.
 * Designed to be called from any page that submits a draw / requestDraw /
 * buyAndDraw / issueAndDraw tx.
 *
 * REQUIRED for recovery: `userRandomNumber` (the userContribution for manual
 * reveal) and `entropyProvider` (the provider snapshot to query fortuna against)
 * are captured here at request time and stored on the entry.
 *
 * `coin: { payToken, decimals, name }` is captured at request time so the
 * watcher can format the eventual bonus without re-fetching.
 */
export async function persistPendingFromReceipt({
    config, txHash, abi, eventName, addPending,
    kind, userRandomNumber, entropyProvider, paidFeeWei,
    fallbackTokenId, fallbackQuantity,
    coin,
}) {
    try {
        const decoded = await decodeRequestedEvent({ config, txHash, abi, eventName })
        if (!decoded) return null
        const entry = {
            seq: decoded.seq,
            tokenId: decoded.tokenId || (fallbackTokenId != null ? fallbackTokenId.toString() : '0'),
            quantity: decoded.quantity ?? Number(fallbackQuantity ?? 0) ?? undefined,
            requestedAt: Math.floor(Date.now() / 1000),
            txHash,
            blockNumber: decoded.blockNumber,
            kind,
            userRandomNumber: userRandomNumber ?? '',
            entropyProvider: entropyProvider ?? undefined,
            feeWei: paidFeeWei != null ? paidFeeWei.toString() : undefined,
            payToken: coin?.payToken ?? null,
            decimals: coin?.decimals ?? null,
            coinName: coin?.name ?? null,
        }
        addPending(entry)
        return entry
    } catch (e) {
        console.warn('persistPendingFromReceipt failed:', e)
        return null
    }
}
