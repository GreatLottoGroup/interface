'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function DrawRedirect() {
    const router = useRouter();
    useEffect(() => {
        router.replace('/launch/lottery/draw/');
    }, [router]);
    return null;
}
