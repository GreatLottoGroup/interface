import { getTransactionReceipt } from 'wagmi/actions';
import { decodeEventLog } from 'viem';

import ScratchCardABI from '@/abi/ScratchCard.json';

/**
 * After a `draw` / `buyAndDraw` tx confirms, decode `ScratchCardDrawRequested`
 * from the receipt to extract `sequenceNumber` (and the request blockNumber,
 * which we use as `fromBlock` when later querying terminal-state events).
 *
 * Returns the parsed entry on success, or `null` if the event isn't found
 * (which can happen if the tx reverted but the write hook still returned the
 * hash, or the entry was bundled by a relayer that hides the request log).
 */
export async function decodeRequestedEvent({ config, txHash }) {
    const receipt = await getTransactionReceipt(config, { hash: txHash });
    for (const log of receipt.logs) {
        try {
            const decoded = decodeEventLog({
                abi: ScratchCardABI,
                data: log.data,
                topics: log.topics,
                eventName: 'ScratchCardDrawRequested',
                strict: false,
            });
            if (decoded?.eventName === 'ScratchCardDrawRequested' && decoded.args) {
                return {
                    seq: decoded.args.sequenceNumber?.toString?.() ?? String(decoded.args.sequenceNumber),
                    tokenId: decoded.args.tokenId?.toString?.() ?? String(decoded.args.tokenId),
                    quantity: Number(decoded.args.quantity ?? 0),
                    blockNumber: receipt.blockNumber != null ? Number(receipt.blockNumber) : undefined,
                    txHash,
                };
            }
        } catch { /* not the event we want, keep scanning */ }
    }
    return null;
}

/**
 * Decode + persist a pending draw entry via the watcher's `addPending`.
 * Designed to be called from any page that submits a draw / buyAndDraw tx.
 *
 * `kind` is the entrypoint that produced the request:
 *   - 'draw'        : `draw(tokenId, quantity, ...)` from a held card
 *   - 'buyAndDraw'  : `buyAndDraw(buyParam, ...)` (purchase + immediate draw)
 *
 * `paidFeeWei` is the value sent (raw fee × 1.2 buffer) — kept for display.
 *
 * `coin: { payToken, decimals, name }` is captured at request time so the
 * watcher / DrawProgress can format the eventual bonus in the right token
 * units without re-fetching the card. The card's payToken cannot change for
 * a given tokenId, so this snapshot is durable.
 */
export async function persistPendingFromReceipt({
    config, txHash, addPending, kind, paidFeeWei,
    fallbackTokenId, fallbackQuantity,
    coin,
}) {
    try {
        const decoded = await decodeRequestedEvent({ config, txHash });
        if (!decoded) return null;
        const entry = {
            seq: decoded.seq,
            tokenId: decoded.tokenId || (fallbackTokenId != null ? fallbackTokenId.toString() : '0'),
            quantity: decoded.quantity || Number(fallbackQuantity ?? 0),
            requestedAt: Math.floor(Date.now() / 1000),
            txHash,
            blockNumber: decoded.blockNumber,
            kind,
            userRandomNumber: '',
            feeWei: paidFeeWei != null ? paidFeeWei.toString() : undefined,
            payToken: coin?.payToken ?? null,
            decimals: coin?.decimals ?? null,
            coinName: coin?.name ?? null,
        };
        addPending(entry);
        return entry;
    } catch (e) {
        console.warn('persistPendingFromReceipt failed:', e);
        return null;
    }
}
