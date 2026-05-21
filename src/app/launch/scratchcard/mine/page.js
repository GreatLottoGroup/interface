'use client';

import Card from '@/launch/components/card';

export default function ScratchCardMine() {
    return (
        <div className="py-2">
            <Card title="My ScratchCards">
                <div className="py-8 text-center text-fg-secondary">
                    <p className="text-sm">Your unburned cards, drawn tickets, and pending payouts.</p>
                    <p className="mt-2 text-xs text-fg-muted uppercase tracking-wider">Coming in M3</p>
                </div>
            </Card>
        </div>
    );
}
