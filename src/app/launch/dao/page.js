'use client';

import { useState } from 'react'

import MyDaoCoin from './components/myDao'
import BeneficiaryList from './components/beneficiaryList'
import BenefitPool from './components/benefitPool'

import { FinalBenefitAddress } from '@/launch/hooks/globalVars'
import useDaoCoin from '@/launch/hooks/contracts/DaoCoin'
import useDaoBenefitPool from '@/launch/hooks/contracts/DaoBenefitPool'

export default function Dao() {
    const [poolBalance, setPoolBalance] = useState(0n);

    return (
        <div className="py-2 flex flex-col gap-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <MyDaoCoin />
                <BenefitPool
                    poolBalance={poolBalance}
                    setPoolBalance={setPoolBalance}
                    useBenefitPool={useDaoBenefitPool}
                />
            </div>
            <BeneficiaryList
                poolBalance={poolBalance}
                useGovCoin={useDaoCoin}
                finalBenefitAddress={FinalBenefitAddress}
            />
        </div>
    );
}
