'use client';

import Card from '@/launch/components/card';

export default function ScratchCardIssue() {
    return (
        <div className="py-2">
            <Card title="Issue a ScratchCard">
                <div className="py-8 text-center text-fg-secondary">
                    <p className="text-sm">Configure and issue a new scratch card series.</p>
                    <p className="mt-2 text-xs text-fg-muted uppercase tracking-wider">Coming in M2</p>
                </div>
            </Card>
        </div>
    );
}
