'use client';
import { useTranslations } from 'next-intl';
import VaultOverview from './components/vaultOverview';
import VaultDeposit from './components/deposit';
import VaultRedeem from './components/redeem';
import Card from '@/launch/components/card';

export default function VaultPage() {
    const t = useTranslations('Vault');
    return (
        <div className="py-2 space-y-4">
            <VaultOverview />
            <Card title={t('deposit.title')}><VaultDeposit /></Card>
            <Card title={t('redeem.title')}><VaultRedeem /></Card>
            <p className="text-xs text-fg-muted">
                {t('note')}
            </p>
        </div>
    );
}
