'use client';

import Card from '@/launch/components/card';

export default function ScratchCardExplore() {
    return (
        <div className="py-2">
            <Card title="Explore ScratchCards">
                <div className="py-8 text-center text-fg-secondary">
                    <p className="text-sm">Browse all available scratch cards.</p>
                    <p className="mt-2 text-xs text-fg-muted uppercase tracking-wider">Coming in M3</p>
                </div>
            </Card>
        </div>
    );
}
