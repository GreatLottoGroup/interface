'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function InvestmentRedirect() {
    const router = useRouter();
    useEffect(() => {
        router.replace('/launch/lottery/investment/');
    }, [router]);
    return null;
}
