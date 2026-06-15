'use client';

import PrizePool from './components/prizePool'
import GreatCoin from './components/greatCoin'

export default function Explore() {
    // Single-track GLC — ETH pools/coin removed.
    return (
        <div className="py-2 grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="flex flex-col gap-4">
                <PrizePool />
            </div>
            <div className="flex flex-col gap-4">
                <GreatCoin isEth={false} />
            </div>
        </div>
    );
}
