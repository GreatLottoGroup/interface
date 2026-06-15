'use client';

import { useState } from 'react'

import MyInvestmentCoin from './components/myInvestment'
import BeneficiaryList from '@/launch/dao/components/beneficiaryList'
import BenefitPool from '@/launch/dao/components/benefitPool'
import Redeem from './components/redeem'
import Deposit from './components/deposit'

import useAddress from '@/launch/hooks/address'
import useCurrentBlock from '@/launch/hooks/currentBlock'
import useInvestmentCoin from '@/launch/hooks/contracts/InvestmentCoin'
import useInvestmentBenefitPool from '@/launch/hooks/contracts/InvestmentBenefitPool'

/**
 * Single-track (stablecoin GLC) investment. The ETH investment vault was dropped
 * from the contracts; only the standard ERC4626 column remains.
 */
function InvestmentColumn({ currentBlock, setCurrentBlock, poolBalance, setPoolBalance, daoBenefitPoolAddr }) {
    return (
        <div className="flex flex-col gap-4">
            <MyInvestmentCoin isEth={false} currentBlock={currentBlock} />
            <BenefitPool
                poolBalance={poolBalance}
                setPoolBalance={setPoolBalance}
                isEth={false}
                useBenefitPool={useInvestmentBenefitPool}
            />
            <Deposit isEth={false} setCurrentBlock={setCurrentBlock} />
            <Redeem isEth={false} setCurrentBlock={setCurrentBlock} />
            <BeneficiaryList
                poolBalance={poolBalance}
                isEth={false}
                useGovCoin={useInvestmentCoin}
                finalBenefitAddress={daoBenefitPoolAddr}
                currentBlock={currentBlock}
            />
        </div>
    );
}

export default function Investment() {
    const { DaoBenefitPoolContractAddress } = useAddress();
    const { currentBlock, setCurrentBlock } = useCurrentBlock();
    const [poolBalance, setPoolBalance] = useState(0n);

    return (
        <div className="py-2 grid grid-cols-1 lg:grid-cols-2 gap-4">
            <InvestmentColumn
                currentBlock={currentBlock}
                setCurrentBlock={setCurrentBlock}
                poolBalance={poolBalance}
                setPoolBalance={setPoolBalance}
                daoBenefitPoolAddr={DaoBenefitPoolContractAddress}
            />
        </div>
    );
}
