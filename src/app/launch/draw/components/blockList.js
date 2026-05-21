'use client';

import { useState, useEffect, useRef, useContext } from 'react'
import { useConfig } from 'wagmi'
import { getBlockNumber } from '@wagmi/core'
import { Search } from 'lucide-react'

import { BlockPeriods, getBlockTime } from '@/launch/hooks/globalVars'
import { usePageNav, PageNav } from '@/launch/hooks/pageNav'
import { useTargetBlock } from '@/launch/hooks/targetBlock'
import { drawTicketList } from '@/launch/hooks/drawNumbers'
import { dateFormatLocal } from '@/launch/hooks/dateFormat'

import Card from '@/launch/components/card'
import List from '@/launch/components/list'
import Metric, { MetricList } from '@/launch/components/metric'
import { DrawGroupBalls } from '@/launch/components/balls'
import BlockStatus from '@/launch/components/blockStatus'
import { glc, gleth, amount, address } from '@/launch/components/coinShow'
import { Button } from '@/components/ui/button'
import Select from '@/components/ui/select'
import ResponsiveModal from '@/components/ui/responsiveModal'
import { IsMobileContext } from '@/hooks/mediaQueryContext'
import { cn } from '@/lib/cn'

const inputCls = cn(
    'h-10 px-3 rounded-md text-sm font-mono min-w-0',
    'border border-border-subtle bg-bg-overlay text-fg',
    'placeholder:text-fg-muted',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan'
);

export default function BlockList({ currentBlock }) {
    const config = useConfig();
    const isMobile = useContext(IsMobileContext);

    const [showList, setShowList]   = useState([]);
    const [curStatus, setCurStatus] = useState('all');
    const [isLoading, setIsLoading] = useState(false);
    const [openDetail, setOpenDetail] = useState(null); // blockNumber string

    const blockSearchEl = useRef(null);

    const {
        listStatus,
        getBlockListFromServer,
        getBlockListByStatusFromServer,
        searchBlockFromServer,
        getTicketsByTokensFromServer,
    } = useTargetBlock();

    const { getPageNavInfo, pageCurrent, pageCount, setPageCurrent, pageSize } = usePageNav();

    const _showBlock = async (info, curBlockNumber) => {
        const maxNumber = curBlockNumber - BlockPeriods;
        if (info.status !== 'drawn' && info.blockNumber <= maxNumber) {
            const ticketList = await getTicketsByTokensFromServer(info.tickets);
            const numberList = ticketList.flatMap((t) => t.numbers);
            [info.normalAwardSumAmount,      info.topBonusMultiples]      = drawTicketList(numberList, info.drawNumber, false);
            [info.normalAwardSumAmountByEth, info.topBonusMultiplesByEth] = drawTicketList(numberList, info.drawNumber, true);
        }
        return info;
    };

    const _showBlockList = async (list) => {
        const cur = await getBlockNumber(config);
        const _list = [];
        for (const item of list) _list.push(await _showBlock(item, cur));
        return _list;
    };

    const searchBlock = async (blockNumber) => {
        const result = await searchBlockFromServer(blockNumber);
        setShowList(await _showBlockList(result));
        getPageNavInfo(1);
    };

    const showListByStatus = async (status, page) => {
        status = status || curStatus;
        page = page || pageCurrent;

        let result, count;
        if (status === 'all') {
            ({ result, count } = await getBlockListFromServer(page, pageSize));
        } else {
            ({ result, count } = await getBlockListByStatusFromServer(status, null, page, pageSize));
        }
        getPageNavInfo(count);
        setShowList(await _showBlockList(result));
    };

    const initBlockList = async () => {
        setIsLoading(true);
        try {
            if (curStatus) await showListByStatus();
        } finally {
            setIsLoading(false);
        }
    };

    const getBlockDrawTime = (blockNumber) => {
        const time = getBlockTime(blockNumber, currentBlock);
        return time ? dateFormatLocal(time) : '-';
    };

    const onSearchClick = () => {
        const blockNumber = blockSearchEl.current.value;
        if (blockNumber) {
            setCurStatus(null);
            setPageCurrent(1);
            searchBlock(blockNumber);
            blockSearchEl.current.value = '';
        }
    };

    useEffect(() => {
        initBlockList();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pageCurrent, curStatus]);

    return (
        <Card title="Block List" subTitle={currentBlock.number?.toString()} reload={initBlockList}>
            {/* Toolbar */}
            <div className="grid grid-cols-1 sm:grid-cols-[12rem_1fr] gap-3 mb-4">
                <Select
                    value={curStatus || ''}
                    options={Object.keys(listStatus).map((v) => ({
                        value: v,
                        label: listStatus[v].name,
                    }))}
                    onChange={(v) => {
                        setCurStatus(v);
                        setPageCurrent(1);
                    }}
                    sheetTitle="Filter by status"
                />

                <div className="grid grid-cols-[1fr_auto] gap-2">
                    <input
                        ref={blockSearchEl}
                        type="number"
                        placeholder="Block number..."
                        className={inputCls}
                        onKeyDown={(e) => e.key === 'Enter' && onSearchClick()}
                    />
                    <Button variant="secondary" size="md" onClick={onSearchClick} className="whitespace-nowrap">
                        <Search size={14} />
                        <span>Search</span>
                    </Button>
                </div>
            </div>

            {/* List */}
            <List list={showList} isLoading={isLoading}>
                <div className="flex flex-col gap-2">
                    {showList.map((item, i) => {
                        const hasDetail = item.drawNumber && item.drawNumber.length > 0 && item.drawNumber[0] > 0;
                        return (
                            <div
                                key={i}
                                className={cn(
                                    'rounded-md border border-border-subtle bg-white/[0.02] hover:bg-bg-overlay transition-colors',
                                    'p-3 md:p-4'
                                )}
                            >
                                <div className="grid grid-cols-1 md:grid-cols-[1.2fr_1fr_1fr_auto] gap-3 md:gap-4 items-start">
                                    {/* Block Info */}
                                    <div className="flex flex-col gap-0.5">
                                        <div className="text-xs uppercase tracking-wider text-fg-muted">Block</div>
                                        <div className="font-mono text-sm">{amount(item.blockNumber, true)}</div>
                                        <div className="text-xs text-fg-muted mt-1">
                                            Tickets: <span className="font-mono text-fg-secondary">{amount(item.tickets.length, true)}</span>
                                        </div>
                                    </div>

                                    {/* Block Prize */}
                                    <div className="flex flex-col gap-1">
                                        <div className="text-xs uppercase tracking-wider text-fg-muted">Prize</div>
                                        <div>{glc(item.blockBalance)}</div>
                                        <div>{gleth(item.blockBalanceEth)}</div>
                                    </div>

                                    {/* Draw numbers / scheduled time */}
                                    <div className="flex flex-col gap-1 min-w-0">
                                        <div className="text-xs uppercase tracking-wider text-fg-muted">Draw</div>
                                        {hasDetail ? (
                                            <div className="flex flex-wrap items-center gap-0.5">
                                                <DrawGroupBalls drawNumbers={item.drawNumber} />
                                            </div>
                                        ) : (
                                            <div className="text-sm text-fg-secondary font-mono">{getBlockDrawTime(item.blockNumber)}</div>
                                        )}
                                    </div>

                                    {/* Status badge */}
                                    <div className="self-start md:self-center">
                                        <BlockStatus
                                            status={item.status}
                                            hasDetail={hasDetail}
                                            toggleDetailShow={hasDetail ? () => setOpenDetail(item.blockNumber.toString()) : null}
                                        />
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>

                <div className="mt-4">
                    <PageNav pageCount={pageCount} pageCurrent={pageCurrent} setPageCurrent={setPageCurrent} />
                </div>
            </List>

            {/* Detail modal */}
            <ResponsiveModal
                open={!!openDetail}
                onOpenChange={(v) => !v && setOpenDetail(null)}
                title={openDetail ? `Block · ${openDetail}` : ''}
            >
                {openDetail && (() => {
                    const item = showList.find((x) => x.blockNumber.toString() === openDetail);
                    if (!item) return null;
                    return (
                        <div className="flex flex-col gap-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="rounded-md border border-border-subtle bg-white/[0.02] p-3">
                                    <div className="text-xs uppercase tracking-wider text-fg-muted mb-2">Standard Coin</div>
                                    <MetricList>
                                        <Metric label="Normal Sum">{glc(item.normalAwardSumAmount)}</Metric>
                                        <Metric label="Top Bonus Count">{amount(item.topBonusMultiples || 0)}</Metric>
                                        {(item.isDraw || item.isRollup) && (
                                            <Metric label="Top Bonus Sum">{glc(item.topBonusSumAmount)}</Metric>
                                        )}
                                    </MetricList>
                                </div>
                                <div className="rounded-md border border-border-subtle bg-white/[0.02] p-3">
                                    <div className="text-xs uppercase tracking-wider text-fg-muted mb-2">Eth Coin</div>
                                    <MetricList>
                                        <Metric label="Normal Sum">{gleth(item.normalAwardSumAmountByEth)}</Metric>
                                        <Metric label="Top Bonus Count">{amount(item.topBonusMultiplesByEth || 0)}</Metric>
                                        {(item.isDraw || item.isRollup) && (
                                            <Metric label="Top Bonus Sum">{gleth(item.topBonusSumAmountByEth)}</Metric>
                                        )}
                                    </MetricList>
                                </div>
                            </div>
                            {(item.isDraw || item.isRollup) && (
                                <div className="flex items-center gap-2 text-sm text-fg-secondary">
                                    <span className="text-xs uppercase tracking-wider text-fg-muted">Opener:</span>
                                    {address(item.opener)}
                                </div>
                            )}
                        </div>
                    );
                })()}
            </ResponsiveModal>
        </Card>
    );
}
