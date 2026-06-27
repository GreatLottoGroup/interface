'use client';

import { useContext } from 'react'
import { useTranslations } from 'next-intl'
import { ConnectKitButton, Avatar } from "connectkit";
import { Wallet } from 'lucide-react'

import { IsDesktopContext } from '@/hooks/mediaQueryContext';
import { Button } from '@/components/ui/button'

export default function ConnectKitButtonCustom() {

    const t = useTranslations('Common');
    const isDesktop = useContext(IsDesktopContext);

    return (
        <ConnectKitButton.Custom>
            {({ isConnected, show, address, truncatedAddress }) => {
                if (isConnected) {
                    return (
                        <Button onClick={show} variant="secondary" size="sm">
                            <Avatar address={address} size={20} />
                            {isDesktop && (
                                <span className="font-mono text-sm">{truncatedAddress}</span>
                            )}
                        </Button>
                    );
                }
                return (
                    <Button onClick={show} variant="primary" size="sm">
                        <Wallet size={16} strokeWidth={2.2} />
                        <span>{t('connectWallet')}</span>
                    </Button>
                );
            }}
        </ConnectKitButton.Custom>
    )
}
