'use client';

import BenefitRateM from './components/benefitRateM';
import VaultM from './components/vaultM';

export default function Management() {
    return (
        <div className="py-2 flex flex-col gap-4">
            <BenefitRateM />
            <VaultM />
        </div>
    );
}
