'use client';

import { useAccount } from 'wagmi'
import { ShieldAlert } from 'lucide-react'

import { isOwner } from '@/launch/hooks/globalVars'

export default function ManagementTemplate({ children }) {
    const { address: accountAddress } = useAccount();

    if (isOwner(accountAddress)) return children;

    return (
        <div className="py-2">
            <div className="rounded-lg border border-warning/30 bg-warning/10 p-6 text-center">
                <ShieldAlert size={24} className="inline-block mb-2 text-warning" />
                <h3 className="text-base font-semibold text-fg">Owner only</h3>
                <p className="text-sm text-fg-secondary mt-1">
                    Please switch to the administrator account to access management.
                </p>
            </div>
        </div>
    );
}
