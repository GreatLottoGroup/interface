'use client';

import { Suspense } from 'react';
import { useAccount } from 'wagmi';
import { useTranslations } from 'next-intl';

import Card from '@/launch/components/card';
import useAddress from '@/launch/hooks/address';

import CardHub from './components/CardHub';

/**
 * 我的刮刮卡 — merged hub (waiting / Drawing / Drawn) replacing the old split
 * my-cards + my-tickets pages (openspec change: scratchcard-draw-reveal-redesign).
 * Thin shell: connection/contract guards → <CardHub/> (wrapped in Suspense because
 * CardHub reads ?tab via useSearchParams, required under static export).
 */
export default function ScratchCardMyCardsPage() {
    const t = useTranslations('ScratchCard');
    const { isConnected } = useAccount();
    const { ScratchCardContractAddress } = useAddress();

    if (!ScratchCardContractAddress) {
        return (
            <div className="py-2">
                <Card title={t('mine.pageTitle')}>
                    <div className="py-8 text-center text-fg-secondary">{t('explore.contractNotConfigured')}</div>
                </Card>
            </div>
        );
    }

    if (!isConnected) {
        return (
            <div className="py-2">
                <Card title={t('mine.pageTitle')}>
                    <div className="py-8 text-center text-fg-secondary">{t('mine.connectWallet')}</div>
                </Card>
            </div>
        );
    }

    return (
        <Suspense fallback={<div className="py-12 text-center text-fg-muted text-sm">{t('mine.loading')}</div>}>
            <CardHub />
        </Suspense>
    );
}
