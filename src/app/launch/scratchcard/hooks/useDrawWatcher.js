'use client';

// Thin scratchcard binding over the shared async-draw watcher
// (async-draw-frontend-shared-layer). Injects the ScratchCard contract, the
// 'scratchcard:pending:' storage bucket, and the entropy config. The shared
// watcher classifies into the EntropyConsumerBase taxonomy
// (requested / recoverable / drawn / unknown) — no refund states.
//
// Returns { entries, watched, statuses, timeoutS, reload, addPending, forget,
// entropyAddress, entropyProvider }, matching the prior surface used by mine/page.

import useAddress from '@/launch/hooks/address';
import sharedUseDrawWatcher from '@/launch/hooks/useDrawWatcher';

import ScratchCardABI from '@/abi/ScratchCard.json';

export const STORAGE_PREFIX = 'scratchcard:pending:';

// Product "drawn" event carrying the payout. The shared watcher pairs it to the fulfilled
// seq by tx hash (both fire in the same Pyth-callback tx) so DrawProgress can show
// result.bonus — the base RequestFulfilled event has no amount.
const SCRATCHCARD_DRAWN_EVENT = (ScratchCardABI.abi || ScratchCardABI).find(
    (x) => x.type === 'event' && x.name === 'ScratchCardDrawn',
);

export default function useDrawWatcher(opts = {}) {
    const { ScratchCardContractAddress, entropyAddress, entropyProvider } = useAddress();
    return sharedUseDrawWatcher({
        contractAddress: ScratchCardContractAddress,
        abi: ScratchCardABI,
        requestFn: 'getRequest',
        timeoutFn: 'entropyTimeout',
        entropyAddress,
        entropyProvider,
        storagePrefix: STORAGE_PREFIX,
        bonusEvent: SCRATCHCARD_DRAWN_EVENT,
        bonusField: 'bonus',
        ...opts,
    });
}
