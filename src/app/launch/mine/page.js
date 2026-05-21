'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function MineRedirect() {
    const router = useRouter();
    useEffect(() => {
        router.replace('/launch/lottery/mine/');
    }, [router]);
    return null;
}
