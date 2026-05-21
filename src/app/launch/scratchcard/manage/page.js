'use client';

import Card from '@/launch/components/card';

export default function ScratchCardManage() {
    return (
        <div className="py-2">
            <Card title="Manage your ScratchCards">
                <div className="py-8 text-center text-fg-secondary">
                    <p className="text-sm">Pause / resume / stop the cards you have issued.</p>
                    <p className="mt-2 text-xs text-fg-muted uppercase tracking-wider">Coming in M2</p>
                </div>
            </Card>
        </div>
    );
}
