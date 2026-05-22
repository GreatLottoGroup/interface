'use client';

import { Info, RefreshCw } from 'lucide-react';
import { formatEther } from 'viem';
import { cn } from '@/lib/cn';

/**
 * Display the current Pyth Entropy fee with the 1.2× buffer the contract
 * requires.
 *
 * The fee is paid in native ETH on every `draw` / `buyAndDraw` request and is
 * NOT refundable on timeout / failure (per the v3.2 design decision). The
 * 1.2× buffer guards against fee rate changes between fetch and submit; any
 * unused portion is refunded by Pyth at the protocol layer.
 *
 * @param {object} props
 * @param {bigint|null} props.fee
 * @param {bigint|null} props.withBuffer
 * @param {boolean} [props.loading]
 * @param {string|null} [props.error]
 * @param {() => void} [props.onRefresh]
 * @param {string} [props.className]
 */
export default function EntropyFeeHint({ fee, withBuffer, loading, error, onRefresh, className }) {
    return (
        <div className={cn(
            'rounded-md border border-border-subtle bg-bg-overlay/40 p-3 text-xs',
            className,
        )}>
            <div className="flex items-center gap-2 mb-1.5">
                <Info size={12} className="text-fg-muted" />
                <span className="uppercase tracking-wider text-fg-muted">Entropy fee (Pyth)</span>
                {onRefresh && (
                    <button
                        type="button"
                        onClick={onRefresh}
                        className={cn(
                            'ml-auto inline-flex items-center gap-1 text-fg-muted hover:text-fg-secondary',
                            loading && 'animate-spin',
                        )}
                        title="Refresh fee quote"
                    >
                        <RefreshCw size={11} />
                    </button>
                )}
            </div>
            {error ? (
                <span className="text-warning">{error}</span>
            ) : fee == null ? (
                <span className="text-fg-muted font-mono">—</span>
            ) : (
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono">
                    <span className="text-fg-muted">Quote</span>
                    <span className="text-right">{formatEth(fee)} ETH</span>
                    <span className="text-fg-muted">Sent (×1.2 buffer)</span>
                    <span className="text-right">{formatEth(withBuffer)} ETH</span>
                </div>
            )}
            <div className="mt-2 text-[0.65rem] text-fg-muted leading-relaxed">
                Paid in native ETH per draw request. Not refunded on timeout or callback
                failure — the buffer covers fee rate changes between fetch and submit.
            </div>
        </div>
    );
}

function formatEth(wei) {
    if (wei == null) return '—';
    try { return Number(formatEther(BigInt(wei))).toFixed(6); } catch { return '—'; }
}
