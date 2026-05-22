'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// Legacy URL → new path. Used by the 5 backward-compat stubs at
// /launch/{issue,explore,mine,draw,investment}/page.js after the M1 reorg.
// output: 'export' has no server-side rewrites, so we ride a thin client
// redirect with a visible "Redirecting…" hint to avoid a blank flash.
export default function RedirectStub({ to }) {
    const router = useRouter();
    useEffect(() => {
        router.replace(to);
    }, [router, to]);
    return (
        <div className="grid place-items-center min-h-[40vh] text-fg-muted text-sm">
            Redirecting…
        </div>
    );
}
