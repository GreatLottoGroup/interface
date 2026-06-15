'use client';

// Thin scratchcard binding over the shared async-draw layer
// (async-draw-frontend-shared-layer). Injects the ScratchCard contract; keeps the
// same return shape { fee, withBuffer, error, loading, updatedAt, refresh } so
// existing call sites are unchanged.

import useAddress from '@/launch/hooks/address';
import sharedUseEntropyFee from '@/launch/hooks/useEntropyFee';

import ScratchCardABI from '@/abi/ScratchCard.json';

export default function useEntropyFee(opts = {}) {
    const { ScratchCardContractAddress } = useAddress();
    return sharedUseEntropyFee({
        contractAddress: ScratchCardContractAddress,
        abi: ScratchCardABI,
        feeFn: 'getEntropyFee',
        ...opts,
    });
}
