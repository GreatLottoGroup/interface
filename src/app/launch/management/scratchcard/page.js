'use client';

import ScratchcardStats from '../components/scratchcardStats';
import ScratchcardEarnings from '../components/scratchcardEarningsAdmin';
import ScratchcardAdmin from '../components/scratchcardAdmin';

export default function Page() {
    return (
        <div className="py-2 space-y-4">
            <ScratchcardStats />
            <ScratchcardEarnings />
            <ScratchcardAdmin />
        </div>
    );
}
