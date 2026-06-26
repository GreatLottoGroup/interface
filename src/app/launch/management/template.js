'use client';

import { useAccount } from 'wagmi'
import { useTranslations } from 'next-intl'
import { ShieldAlert } from 'lucide-react'

import { isOwner } from '@/launch/hooks/globalVars'

export default function ManagementTemplate({ children }) {
    const { address: accountAddress } = useAccount();
    const t = useTranslations('Management.ownerOnly');

    if (isOwner(accountAddress)) return children;

    return (
        <div className="py-2">
            <div className="rounded-lg border border-warning/30 bg-warning/10 p-6 text-center">
                <ShieldAlert size={24} className="inline-block mb-2 text-warning" />
                <h3 className="text-base font-semibold text-fg">{t('title')}</h3>
                <p className="text-sm text-fg-secondary mt-1">
                    {t('message')}
                </p>
            </div>
        </div>
    );
}
