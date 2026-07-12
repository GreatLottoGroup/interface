'use client';

import LotteryStats from '../components/lotteryStats';
import LotteryAdmin from '../components/lotteryAdmin';

export default function Page() {
    return (
        <div className="py-2 space-y-4">
            <LotteryStats />
            <LotteryAdmin />
        </div>
    );
}
