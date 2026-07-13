'use client';

import { useContext, useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useChainId, useWatchAsset } from 'wagmi';
import { Copy, Check, ExternalLink } from 'lucide-react';

import { shortAddress, getAddressUrl } from '@/launch/hooks/globalVars';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';
import { cn } from '@/lib/cn';

// Compact asset-address bar for a Card header: shows a short address with copy + block-explorer
// link, and — only when `watch` is supplied — a "🦊 Add to Wallet" button that imports the ERC-20
// into the connected wallet via wallet_watchAsset.
//
// Props:
//   address  required — the contract/asset address; renders nothing when falsy (unconfigured chains
//            carry empty-string addresses in address.json, so the bar auto-hides there).
//   label    optional short prefix ("GLC" / "Ticket NFT" / "Card NFT").
//   watch    optional { symbol, decimals, image } — presence enables the ERC-20 add-to-wallet
//            button. Omit for NFTs (ERC-721 watchAsset needs a specific tokenId, so a whole
//            collection can't be one-click added — we surface copy + explorer only).
export default function AssetAddress({ address, label, watch }) {
    const t = useTranslations('AssetAddress');
    const chainId = useChainId();
    const setGlobalToast = useContext(SetGlobalToastContext);
    const { watchAssetAsync } = useWatchAsset();
    const [copied, setCopied] = useState(false);

    if (!address) return null;

    const explorerUrl = getAddressUrl(chainId, address);

    const copyExecute = async () => {
        try {
            await navigator.clipboard.writeText(address);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch (e) {
            setGlobalToast?.({ status: 'error', subTitle: label || 'address', message: String(e?.message ?? e) });
        }
    };

    const addExecute = async () => {
        if (!watch) return;
        try {
            // wallet_watchAsset requires an absolute image URL; the coin icon is a /public path.
            const image =
                watch.image && typeof window !== 'undefined'
                    ? `${window.location.origin}${watch.image}`
                    : undefined;
            await watchAssetAsync({
                type: 'ERC20',
                options: { address, symbol: watch.symbol, decimals: watch.decimals, image },
            });
            setGlobalToast?.({ status: 'success', subTitle: watch.symbol, message: t('addSuccess', { symbol: watch.symbol }) });
        } catch (e) {
            setGlobalToast?.({ status: 'error', subTitle: watch.symbol, message: t('addError', { symbol: watch.symbol }) });
        }
    };

    return (
        <div
            data-testid="asset-address"
            className="mb-3 pb-3 border-b border-white/[0.06] flex items-center gap-2 flex-wrap text-xs"
        >
            {label && <span className="text-fg-muted uppercase tracking-wider">{label}</span>}
            <span data-testid="asset-address-value" className="font-mono text-fg-secondary">
                {shortAddress(address)}
            </span>

            <button
                type="button"
                onClick={copyExecute}
                aria-label={t('copy')}
                title={copied ? t('copied') : t('copy')}
                data-testid="asset-address-copy"
                className="inline-flex items-center justify-center h-6 w-6 rounded-md text-fg-muted hover:text-fg hover:bg-bg-overlay transition-colors"
            >
                {copied ? <Check size={13} className="text-success" /> : <Copy size={13} />}
            </button>

            {explorerUrl && (
                <a
                    href={explorerUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    aria-label={t('explorer')}
                    title={t('explorer')}
                    data-testid="asset-address-explorer"
                    className="inline-flex items-center justify-center h-6 w-6 rounded-md text-fg-muted hover:text-fg hover:bg-bg-overlay transition-colors"
                >
                    <ExternalLink size={13} />
                </a>
            )}

            {watch && (
                <button
                    type="button"
                    onClick={addExecute}
                    data-testid="asset-address-add"
                    className={cn(
                        'inline-flex items-center gap-1.5 ml-auto',
                        'px-2.5 py-1 rounded-full',
                        'bg-bg-overlay border border-border-subtle',
                        'text-fg text-xs font-medium',
                        'hover:bg-white/[0.08] transition-colors'
                    )}
                >
                    <Image src="/metamask.svg" alt="" width={15} height={15} className="shrink-0" />
                    {t('addToWallet', { symbol: watch.symbol })}
                </button>
            )}
        </div>
    );
}
