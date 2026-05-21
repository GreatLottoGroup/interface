'use client';

import { useState, useContext } from 'react'
import { Coins, Bitcoin } from 'lucide-react'

import MyInvestmentCoin from './components/myInvestment'
import BeneficiaryList from '@/launch/dao/components/beneficiaryList'
import BenefitPool from '@/launch/dao/components/benefitPool'
import Redeem from './components/redeem'
import Deposit from './components/deposit'

import useAddress from '@/launch/hooks/address'
import { IsMobileContext } from '@/hooks/mediaQueryContext'
import useCurrentBlock from '@/launch/hooks/currentBlock'
import useInvestmentCoin from '@/launch/hooks/contracts/InvestmentCoin'
import useInvestmentEth from '@/launch/hooks/contracts/InvestmentEth'
import useInvestmentBenefitPool from '@/launch/hooks/contracts/InvestmentBenefitPool'

import { cn } from '@/lib/cn'

const TABS = [
    { key: 'standard', label: 'Standard Coin', Icon: Coins },
    { key: 'eth',      label: 'ETH Coin',      Icon: Bitcoin },
];

function InvestmentColumn({ isEth, currentBlock, setCurrentBlock, poolBalance, setPoolBalance, useGovCoin, daoBenefitPoolAddr }) {
    return (
        <div className="flex flex-col gap-4">
            <MyInvestmentCoin isEth={isEth} currentBlock={currentBlock} />
            <BenefitPool
                poolBalance={poolBalance}
                setPoolBalance={setPoolBalance}
                isEth={isEth}
                useBenefitPool={useInvestmentBenefitPool}
            />
            <Deposit isEth={isEth} setCurrentBlock={setCurrentBlock} />
            <Redeem isEth={isEth} setCurrentBlock={setCurrentBlock} />
            <BeneficiaryList
                poolBalance={poolBalance}
                isEth={isEth}
                useGovCoin={useGovCoin}
                finalBenefitAddress={daoBenefitPoolAddr}
                currentBlock={currentBlock}
            />
        </div>
    );
}

export default function Investment() {
    const isMobile = useContext(IsMobileContext);
    const { DaoBenefitPoolContractAddress } = useAddress();
    const { currentBlock, setCurrentBlock } = useCurrentBlock();

    const [poolBalance,      setPoolBalance]      = useState(0n);
    const [poolBalanceByEth, setPoolBalanceByEth] = useState(0n);

    const [tab, setTab] = useState('standard');

    if (isMobile) {
        return (
            <div className="py-2">
                <div className="-mx-4 mb-4 overflow-x-auto">
                    <div className="px-4 inline-flex items-center gap-1 min-w-max">
                        {TABS.map(({ key, label, Icon }) => {
                            const active = tab === key;
                            return (
                                <button
                                    key={key}
                                    type="button"
                                    onClick={() => setTab(key)}
                                    className={cn(
                                        'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-sm whitespace-nowrap transition-all',
                                        active
                                            ? 'text-fg bg-bg-overlay shadow-[inset_0_0_0_1px_var(--border-subtle)]'
                                            : 'text-fg-secondary hover:text-fg hover:bg-bg-overlay'
                                    )}
                                >
                                    <Icon size={14} />
                                    <span>{label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {tab === 'standard' && (
                    <InvestmentColumn
                        isEth={false}
                        currentBlock={currentBlock}
                        setCurrentBlock={setCurrentBlock}
                        poolBalance={poolBalance}
                        setPoolBalance={setPoolBalance}
                        useGovCoin={useInvestmentCoin}
                        daoBenefitPoolAddr={DaoBenefitPoolContractAddress}
                    />
                )}
                {tab === 'eth' && (
                    <InvestmentColumn
                        isEth={true}
                        currentBlock={currentBlock}
                        setCurrentBlock={setCurrentBlock}
                        poolBalance={poolBalanceByEth}
                        setPoolBalance={setPoolBalanceByEth}
                        useGovCoin={useInvestmentEth}
                        daoBenefitPoolAddr={DaoBenefitPoolContractAddress}
                    />
                )}
            </div>
        );
    }

    return (
        <div className="py-2 grid grid-cols-1 lg:grid-cols-2 gap-4">
            <InvestmentColumn
                isEth={false}
                currentBlock={currentBlock}
                setCurrentBlock={setCurrentBlock}
                poolBalance={poolBalance}
                setPoolBalance={setPoolBalance}
                useGovCoin={useInvestmentCoin}
                daoBenefitPoolAddr={DaoBenefitPoolContractAddress}
            />
            <InvestmentColumn
                isEth={true}
                currentBlock={currentBlock}
                setCurrentBlock={setCurrentBlock}
                poolBalance={poolBalanceByEth}
                setPoolBalance={setPoolBalanceByEth}
                useGovCoin={useInvestmentEth}
                daoBenefitPoolAddr={DaoBenefitPoolContractAddress}
            />
        </div>
    );
}
