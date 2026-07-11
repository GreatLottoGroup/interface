'use client';

import { useTranslations } from 'next-intl';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { Wallet } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

/**
 * In-page "connect wallet" call-to-action — a prominent primary button that opens
 * the RainbowKit connect modal. Used to REPLACE the payment area on buy pages while
 * no wallet is connected (lottery buy-ticket · scratchcard card detail), so a visitor
 * can browse the page but is nudged to connect before paying.
 *
 * Distinct from the header <ConnectWalletButton>: that one shows chain + account chips
 * once connected (via the full RainbowKit widget); this is a plain disconnected-only CTA.
 */
export default function ConnectWalletCta({ className, size = 'lg', fullWidth = true, iconSize = 16, label }) {
    const t = useTranslations('Common');
    return (
        <ConnectButton.Custom>
            {({ openConnectModal, mounted }) => (
                <Button
                    type="button"
                    variant="primary"
                    size={size}
                    disabled={!mounted}
                    onClick={openConnectModal}
                    className={cn(fullWidth && 'w-full', 'justify-center', className)}
                >
                    <Wallet size={iconSize} />
                    {label || t('connectWallet')}
                </Button>
            )}
        </ConnectButton.Custom>
    );
}
