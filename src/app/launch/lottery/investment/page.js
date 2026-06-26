'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import Card from '@/launch/components/card';
import InvestmentDeposit from './components/deposit';
import MyInvestment from './components/myInvestment';

// Phase F: position-NFT investment management (PC-only, entered from the
// lottery domain). Open a position (deposit → mint InvestmentPosition NFT) and
// manage existing positions (claim benefit / redeem).
export default function Investment() {
    const t = useTranslations('Investment');
    // Bumped after a deposit so the positions gallery reloads.
    const [refreshKey, setRefreshKey] = useState(0);

    return (
        <div className="py-2 grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="flex flex-col gap-4">
                <Card title={t('deposit.title')}>
                    <InvestmentDeposit onDeposited={() => setRefreshKey((k) => k + 1)} />
                </Card>
            </div>
            <div className="flex flex-col gap-4">
                <Card title={t('gallery.title')}>
                    <MyInvestment refreshKey={refreshKey} />
                </Card>
            </div>
        </div>
    );
}
