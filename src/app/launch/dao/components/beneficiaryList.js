'use client';

import { useState, useEffect } from 'react'
import { useAccount } from 'wagmi'

import Card from '@/launch/components/card'
import { glc, gleth, address, rate } from '@/launch/components/coinShow'
import { cn } from '@/lib/cn'

export default function BeneficiaryList({ poolBalance, poolBalanceByEth, isEth, useGovCoin, finalBenefitAddress }) {

    const { address: accountAddress } = useAccount();

    const [benefitList,      setBenefitList]      = useState([]);
    const [benefitListByEth, setBenefitListByEth] = useState([]);

    const { getBeneficiaryListData } = useGovCoin();

    const refreshBenefitList = async () => {
        const list = await getBeneficiaryListData(poolBalance, finalBenefitAddress);
        setBenefitList(list);

        if (poolBalanceByEth && poolBalanceByEth > 0n) {
            const listByEth = await getBeneficiaryListData(poolBalance, finalBenefitAddress);
            setBenefitListByEth(listByEth);
        }
    };

    useEffect(() => {
        refreshBenefitList();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountAddress, poolBalance]);

    const showEth = poolBalanceByEth && poolBalanceByEth > 0n;

    return (
        <Card title="Beneficiary List" reload={refreshBenefitList}>
            <div className="overflow-x-auto -mx-1">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-border-subtle">
                            <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">Address</th>
                            <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">Rate</th>
                            <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">Amount</th>
                            {showEth && (
                                <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">Amount (Eth)</th>
                            )}
                        </tr>
                    </thead>
                    <tbody>
                        {benefitList.length === 0 && (
                            <tr>
                                <td colSpan={showEth ? 4 : 3} className="px-2 py-4 text-center text-fg-muted">No beneficiaries</td>
                            </tr>
                        )}
                        {benefitList.map((item, i) => (
                            <tr
                                key={i}
                                className={cn('border-b border-white/[0.04] last:border-b-0 hover:bg-bg-overlay')}
                            >
                                <td className="px-2 py-2">{address(item.address)}</td>
                                <td className="px-2 py-2">
                                    {item.rate === 0n ? (
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs border bg-danger/10 text-danger border-danger/40">
                                            Final Benefit
                                        </span>
                                    ) : rate(Number(item.rate) / 10 ** 8)}
                                </td>
                                <td className="px-2 py-2">
                                    {isEth ? gleth(item.amount) : glc(item.amount)}
                                </td>
                                {showEth && (
                                    <td className="px-2 py-2">{gleth(benefitListByEth[i]?.amount)}</td>
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </Card>
    );
}
