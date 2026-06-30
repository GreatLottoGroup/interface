'use client';

import { useContext, useEffect, useState } from 'react';
import { useConfig } from 'wagmi'
import { watchChainId } from 'wagmi/actions'
import { ChainIcon } from 'connectkit';
import { RefreshCw, Trash2, Loader2, ExternalLink } from 'lucide-react';

import { chains, getTxUrl } from '@/launch/hooks/globalVars'
import { IsMobileContext, IsDesktopContext } from '@/hooks/mediaQueryContext';
import { Button } from '@/components/ui/button'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { Sheet, SheetTrigger, SheetContent } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'

function StatusPill({ status }) {
    if (status === 'success') {
        return <span className="text-success text-xs font-medium capitalize">{status}</span>
    }
    if (status === 'reverted') {
        return <span className="text-danger text-xs font-medium capitalize">{status}</span>
    }
    return (
        <span className="inline-flex items-center gap-1 text-warning text-xs font-medium capitalize">
            {status}
            <Loader2 size={10} className="animate-spin" />
        </span>
    )
}

function TransactionsContent({ transactions, checkTransactions, delTransaction, chainId, chainName }) {
    const reversed = [...transactions].reverse();
    return (
        <div className="flex flex-col">
            <div className="flex items-center justify-between px-3 py-2 border-b border-border-subtle">
                <span className="text-xs uppercase tracking-wider text-fg-muted">Your Transactions</span>
                <div className="flex gap-1">
                    <button
                        onClick={checkTransactions}
                        className="h-7 w-7 grid place-items-center rounded text-fg-secondary hover:text-fg hover:bg-bg-overlay"
                        aria-label="Refresh"
                    >
                        <RefreshCw size={14} />
                    </button>
                    <button
                        onClick={delTransaction}
                        className="h-7 w-7 grid place-items-center rounded text-fg-secondary hover:text-danger hover:bg-bg-overlay"
                        aria-label="Clear"
                    >
                        <Trash2 size={14} />
                    </button>
                </div>
            </div>

            {reversed.length === 0 ? (
                <div className="px-3 py-6 text-center text-fg-muted text-sm">No Transactions</div>
            ) : (
                <ul className="max-h-96 overflow-y-auto py-1">
                    {reversed.map((trans, i) => {
                        const link = getTxUrl(chainId, trans.hash);
                        const Wrapper = link ? 'a' : 'div';
                        const wrapperProps = link
                            ? { href: link, target: '_blank', rel: 'noopener noreferrer' }
                            : {};
                        return (
                        <li key={i}>
                            <Wrapper
                                {...wrapperProps}
                                className="flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-bg-overlay group"
                            >
                                <span className="text-sm capitalize truncate">{trans.action}</span>
                                <span className="flex flex-col items-end gap-0.5 shrink-0">
                                    <StatusPill status={trans.status} />
                                    <span className="text-[0.7rem] text-fg-muted font-mono">{trans.time}</span>
                                </span>
                                <ExternalLink size={12} className="text-fg-muted opacity-0 group-hover:opacity-100 shrink-0" />
                            </Wrapper>
                        </li>
                        );
                    })}
                </ul>
            )}
        </div>
    )
}

export default function TransactionBar({ transactions, checkTransactions, hasPendingTrans, delTransaction }) {

    const config = useConfig();
    const chainId = config.state.chainId;
    const chainName = chains[chainId];

    const isMobile = useContext(IsMobileContext);
    const isDesktop = useContext(IsDesktopContext);
    const [open, setOpen] = useState(false);

    const hasPending = hasPendingTrans(transactions) > -1;

    // watchChainId 返回 unwatch；必须在 effect 里订阅 + 清理。
    // 原先写在 render body 里，每次渲染都注册一个新监听器且从不解绑 —— 监听器累积泄漏，
    // 链切换时会触发 N 次 reload。
    useEffect(() => {
        const unwatch = watchChainId(config, {
            onChange() {
                window.location.reload();
            }
        });
        return unwatch;
    }, [config]);

    const trigger = (
        <Button variant="secondary" size="sm" className="relative">
            <span className="inline-flex items-center" aria-hidden>
                <ChainIcon id={chainId} />
            </span>
            {isDesktop && (
                <span className="capitalize ml-1">{chainName}</span>
            )}
            {hasPending && (
                <span
                    aria-label="Pending transactions"
                    className={cn(
                        'absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full',
                        'bg-warning ring-2 ring-bg-base',
                        'animate-pulse'
                    )}
                />
            )}
        </Button>
    );

    const content = (
        <TransactionsContent
            transactions={transactions}
            checkTransactions={checkTransactions}
            delTransaction={delTransaction}
            chainId={chainId}
            chainName={chainName}
        />
    );

    if (isMobile) {
        return (
            <Sheet open={open} onOpenChange={setOpen}>
                <SheetTrigger asChild>{trigger}</SheetTrigger>
                <SheetContent srTitle="Transactions">{content}</SheetContent>
            </Sheet>
        )
    }

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>{trigger}</PopoverTrigger>
            <PopoverContent className="w-80 p-0">{content}</PopoverContent>
        </Popover>
    )
}
