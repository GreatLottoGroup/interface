'use client';

import { useState, useEffect } from 'react'
import { RefreshCw } from 'lucide-react'

import useCallable from '@/launch/hooks/contracts/base/Callable'
import useAddress from '@/launch/hooks/address'

import Card from '@/launch/components/card'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'

const ROWS = [
    { name: 'GreatLottoCoin',  addrKey: 'GreatCoinContractAddress',           callerKey: 'PrizePoolContractAddress' },
    { name: 'GreatLottoEth',   addrKey: 'GreatEthContractAddress',            callerKey: 'PrizePoolContractAddress' },
    { name: 'GuaranteePool',   addrKey: 'GuaranteePoolContractAddress',       callerKey: 'PrizePoolContractAddress' },
    { name: 'InvestmentCoin',  addrKey: 'InvestmentCoinContractAddress',      callerKey: 'PrizePoolContractAddress' },
    { name: 'InvestmentEth',   addrKey: 'InvestmentEthContractAddress',       callerKey: 'PrizePoolContractAddress' },
    { name: 'DaoCoin',         addrKey: 'DaoCoinContractAddress',             callerKey: 'PrizePoolContractAddress' },
    { name: 'PrizePool',       addrKey: 'PrizePoolContractAddress',           callerKey: 'GreatLottoContractAddress' },
    { name: 'GreatLottoNFT',   addrKey: 'GreatNftContractAddress',            callerKey: 'GreatLottoContractAddress' },
];

export default function SetCaller() {

    const addrs = useAddress();
    const { getCallers, transferCaller, isLoading, isPending } = useCallable();

    const [callerMap, setCallerMap] = useState({});

    const refreshAllCallers = async () => {
        const next = {};
        for (const r of ROWS) {
            next[r.name] = await getCallers(addrs[r.addrKey]);
        }
        setCallerMap(next);
    };

    const setCaller = async (name, addr, newCaller) => {
        await transferCaller(addr, newCaller);
        const callers = await getCallers(addr);
        setCallerMap((prev) => ({ ...prev, [name]: callers }));
    };

    const refreshOne = async (name, addr) => {
        const callers = await getCallers(addr);
        setCallerMap((prev) => ({ ...prev, [name]: callers }));
    };

    useEffect(() => {
        refreshAllCallers();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <div className="py-2">
            <Card title="Set Caller" reload={refreshAllCallers}>
                <div className="flex flex-col">
                    {ROWS.map((r) => {
                        const callers = callerMap[r.name] || [];
                        const addr = addrs[r.addrKey];
                        const newCaller = addrs[r.callerKey];
                        return (
                            <div
                                key={r.name}
                                className={cn(
                                    'grid grid-cols-1 md:grid-cols-[12rem_minmax(0,1fr)] gap-3 items-start',
                                    'py-3 border-b border-white/[0.04] last:border-b-0'
                                )}
                            >
                                <div className="flex items-center gap-2">
                                    <span className="text-xs uppercase tracking-wider text-fg-muted">{r.name}</span>
                                </div>
                                {callers.length > 0 ? (
                                    <div className="flex flex-wrap items-center gap-2">
                                        {callers.map((c, i) => (
                                            <span
                                                key={i}
                                                className="font-mono text-xs px-2 py-1 rounded bg-bg-overlay border border-border-subtle break-all"
                                            >
                                                {c}
                                            </span>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Button
                                            variant="primary"
                                            size="sm"
                                            disabled={!!(isLoading || isPending)}
                                            onClick={() => setCaller(r.name, addr, newCaller)}
                                        >
                                            Set Caller{(isLoading || isPending) ? ' ...' : ''}
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            aria-label="Refresh"
                                            onClick={() => refreshOne(r.name, addr)}
                                            className="!h-9 !w-9 !min-h-9 !min-w-9"
                                        >
                                            <RefreshCw size={14} />
                                        </Button>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </Card>
        </div>
    );
}
