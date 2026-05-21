'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// Legacy URL → moved to /launch/lottery/issue (M1 route reorg).
// Kept as a thin client redirect for backward compatibility under output: 'export'.
export default function IssueRedirect() {
    const router = useRouter();
    useEffect(() => {
        router.replace('/launch/lottery/issue/');
    }, [router]);
    return null;
}
