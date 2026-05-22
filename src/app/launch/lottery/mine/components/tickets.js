'use client';

import { useState, useEffect, useContext } from 'react'
import { useConfig, useAccount } from 'wagmi'
import { Ticket as TicketIcon, ExternalLink, Loader2 } from 'lucide-react'

import { drawTicketList } from '@/launch/hooks/drawNumbers'
import { dateFormatLocal } from '@/launch/hooks/dateFormat'
import { BlockPeriods, IssueInterval, getBlockTime, getNftMarketplaceUrl } from '@/launch/hooks/globalVars'
import useAddress from '@/launch/hooks/address'
import useGreatLottoNft from '@/launch/hooks/contracts/GreatLottoNft'
import useCurrentBlock from '@/launch/hooks/currentBlock'
import { useTargetBlock } from '@/launch/hooks/targetBlock'
import { usePageNav, PageNav } from '@/launch/hooks/pageNav'

import { Ball } from '@/launch/components/balls'
import Card from '@/launch/components/card'
import List from '@/launch/components/list'
import BlockStatus from '@/launch/components/blockStatus'
import { coinShow, glc, gleth, amount, address } from '@/launch/components/coinShow'

import ResponsiveModal from '@/components/ui/responsiveModal'
import { IsMobileContext } from '@/hooks/mediaQueryContext'
import { cn } from '@/lib/cn'

// ===================================================================
// Helpers
// ===================================================================

const getOpenSeaUrl = (chainId, nftAddr, tokenId) => getNftMarketplaceUrl(chainId, nftAddr, tokenId);

const isBallDraw = (targetBlocks, num, isBlue) => {
    for (const tb of targetBlocks) {
        if (isBlue) {
            if (tb.drawNumber.slice(0, 6).indexOf(num) > -1) return true;
        } else {
            if (tb.drawNumber[6] === num) return true;
        }
    }
    return false;
};

const isBallDrawFromNumsList = (numsList, num, isBlue) => {
    for (const ns of numsList) {
        if (isBlue) {
            if (ns[0].indexOf(num) > -1 || ns[1].indexOf(num) > -1) return true;
        } else {
            if (ns[2].indexOf(num) > -1) return true;
        }
    }
    return false;
};

// ===================================================================
// Ticket detail modal content
// ===================================================================

function TicketDetailContent({ item, svgString, NFTSVGAddress, GreatNftContractAddress, openSeaUrl, isMobile, getTokenName }) {
    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1 text-sm text-fg-secondary">
                <div className="flex flex-wrap gap-2">
                    <span className="text-fg-muted">GreatLottoNFT:</span>
                    {address(GreatNftContractAddress)}
                </div>
                <div className="flex flex-wrap gap-2">
                    <span className="text-fg-muted">GreatLottoNFTSVG:</span>
                    {address(NFTSVGAddress)}
                </div>
            </div>

            <div className={cn(
                'flex gap-4',
                isMobile ? 'flex-col items-stretch' : 'flex-row items-start'
            )}>
                <div className="flex-1 grid place-items-center min-h-[200px] rounded-md bg-white/[0.025] p-2">
                    {svgString ? (
                        openSeaUrl ? (
                            <a
                                href={openSeaUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block group"
                            >
                                <div
                                    className="text-center group-hover:opacity-80 transition-opacity"
                                    dangerouslySetInnerHTML={{ __html: svgString }}
                                />
                                <div className="mt-2 inline-flex items-center gap-1 text-xs text-fg-muted">
                                    <span>Open in OpenSea</span>
                                    <ExternalLink size={12} />
                                </div>
                            </a>
                        ) : (
                            <div
                                className="text-center"
                                dangerouslySetInnerHTML={{ __html: svgString }}
                            />
                        )
                    ) : (
                        <Loader2 size={22} className="animate-spin text-fg-muted" />
                    )}
                </div>

                <div className={cn(
                    'flex flex-col gap-1.5 text-sm',
                    isMobile ? 'flex-row flex-wrap gap-x-4 gap-y-2' : ''
                )}>
                    <DataRow label="TokenId">{amount(item.tokenId, true)}</DataRow>
                    <DataRow label="Multiple">{amount(item.multiple, true)}</DataRow>
                    <DataRow label="Periods">{amount(item.periods, true)}</DataRow>
                    <DataRow label="Target Block">{amount(item.targetBlockNumber, true)}</DataRow>
                    <DataRow label="Counts">{amount(item.count, true)}</DataRow>
                    <DataRow label="Price">{coinShow(getTokenName(item.payToken), item.amount, !item.isEth)}</DataRow>
                    <DataRow label="Channel">{amount(item.channelId, true)}</DataRow>
                </div>
            </div>
        </div>
    );
}

function DataRow({ label, children }) {
    return (
        <div className="inline-flex items-center gap-2 whitespace-nowrap">
            <span className="text-fg-muted text-xs uppercase tracking-wider">{label}:</span>
            {children}
        </div>
    );
}

// ===================================================================
// Draw detail modal content
// ===================================================================

function DrawDetailContent({ item, currentBlock, isMobile, getDrawStatus, getWinNumbers, getDrawDetail }) {
    return (
        <div className="overflow-x-auto">
            <table className="w-full text-sm">
                <thead>
                    <tr className="border-b border-border-subtle">
                        <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">Target Block</th>
                        <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">Winning Numbers</th>
                        {!isMobile && (
                            <>
                                <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">Status</th>
                                <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">Award</th>
                            </>
                        )}
                    </tr>
                </thead>
                <tbody>
                    {currentBlock?.number && item.targetBlocks.map((block, i) => (
                        <tr key={i} className="border-b border-white/[0.04] last:border-b-0 hover:bg-bg-overlay">
                            <td className="px-2 py-3 align-top">
                                <div className="flex flex-col gap-1.5">
                                    {amount(block.blockNumber, true)}
                                    {isMobile && <BlockStatus status={getDrawStatus(block)} hasDetail={false} />}
                                    {isMobile && <div>{getDrawDetail(item.numbers, block, item.isEth)}</div>}
                                </div>
                            </td>
                            <td className="px-2 py-3 align-top">
                                <div className="flex flex-wrap items-center gap-0.5">
                                    {getWinNumbers(item.numbers, block)}
                                </div>
                            </td>
                            {!isMobile && (
                                <td className="px-2 py-3 align-top">
                                    <BlockStatus status={getDrawStatus(block)} hasDetail={false} />
                                </td>
                            )}
                            {!isMobile && (
                                <td className="px-2 py-3 align-top">
                                    {getDrawDetail(item.numbers, block, item.isEth)}
                                </td>
                            )}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

// ===================================================================
// Main
// ===================================================================

export default function Tickets() {

    const config = useConfig();
    const chainId = config.state.chainId;
    const { address: accountAddress } = useAccount();

    const { currentBlock, setCurrentBlock } = useCurrentBlock();
    const { getTokenName, GreatNftContractAddress } = useAddress();
    const { getNftSVG, getNFTSVGAddress } = useGreatLottoNft();
    const { getPageNavInfo, pageCurrent, pageCount, setPageCurrent, pageSize } = usePageNav();
    const { getBlockListByNumbersFromServer, getTicketsByOwnerFromServer } = useTargetBlock();
    const isMobile = useContext(IsMobileContext);

    const [nftList, setNftList] = useState([]);
    const [ticketSVGs, setTicketSVGs] = useState({});
    const [openTicket, setOpenTicket] = useState(null);   // tokenId being shown
    const [openStatus,  setOpenStatus]  = useState(null);
    const [isLoading, setIsLoading] = useState(false);
    const [NFTSVGAddress, setNFTSVGAddress] = useState();

    const refreshNftList = async (page) => {
        page = page || pageCurrent;
        const { result, count } = await getTicketsByOwnerFromServer(accountAddress, page, pageSize);
        getPageNavInfo(count);

        const blockNumbers = [];
        for (const t of result) {
            for (let j = 0; j < t.periods; j++) {
                const bn = BigInt(t.targetBlockNumber) + IssueInterval * BigInt(j);
                if (blockNumbers.indexOf(bn) === -1) blockNumbers.push(bn);
            }
        }
        const targetBlocks = await getBlockListByNumbersFromServer(blockNumbers);
        const tbMap = {};
        for (const b of targetBlocks) tbMap[b.blockNumber] = b;

        const list = result.map((t) => {
            const _targetBlocks = [];
            for (let j = 0; j < t.periods; j++) {
                const bn = BigInt(t.targetBlockNumber) + IssueInterval * BigInt(j);
                _targetBlocks.push(tbMap[bn]);
            }
            return { ...t, targetBlocks: _targetBlocks };
        });

        setNftList(list);
        return list;
    };

    const initNftList = async () => {
        setIsLoading(true);
        try {
            await refreshNftList();
            setNFTSVGAddress(await getNFTSVGAddress());
        } finally {
            setIsLoading(false);
        }
    };

    const ensureTicketSvg = async (tokenId) => {
        const key = tokenId.toString();
        if (ticketSVGs[key]) return;
        const svg = await getNftSVG(tokenId);
        setTicketSVGs((prev) => ({ ...prev, [key]: svg }));
    };

    const getDrawStatus = (block) => {
        if (!currentBlock?.number) return;
        if (block.blockNumber >= Number(currentBlock.number - BlockPeriods)) return 'waitingDraw';
        if (block.isDraw) return 'drawn';
        if (block.isRollup) return 'rolled';
        if (block.blockNumber >= Number(currentBlock.number - 256n)) return 'waitingDraw';
        return 'waitingRollup';
    };

    const getWinNumbers = (numsList, block) => {
        if (block.blockNumber >= currentBlock.number - BlockPeriods) {
            const time = getBlockTime(block.blockNumber, currentBlock);
            return time ? amount(dateFormatLocal(time), true) : '-';
        }
        let drawNumber = block.drawNumber;
        drawNumber = [...drawNumber.slice(0, 6).sort((a, b) => a - b), drawNumber[6]];
        return drawNumber.map((num, i) => (
            <Ball
                key={i}
                number={num}
                type={i < 6 ? 'brave' : 'red'}
                isDraw={isBallDrawFromNumsList(numsList, num, i < 6)}
            />
        ));
    };

    const getDrawDetail = (numsList, block, isEth) => {
        if (block.blockNumber >= currentBlock.number - BlockPeriods) return '-';
        const drawNumber = block.drawNumber;
        const [bonus, topBonus] = drawTicketList(numsList, drawNumber, isEth);

        if (bonus === 0n && topBonus === 0n) {
            return (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs border bg-danger/10 text-danger border-danger/40">
                    Losing Lottery
                </span>
            );
        }
        return (
            <div className="flex flex-col gap-1 text-sm">
                <div>Normal: {isEth ? gleth(bonus) : glc(bonus)}</div>
                <div>Top Bonus: {amount(topBonus, true)}</div>
            </div>
        );
    };

    useEffect(() => {
        initNftList();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountAddress, pageCurrent]);

    return (
        <Card
            title="My Tickets"
            subTitle={currentBlock.number?.toString()}
            reload={async () => { setCurrentBlock(); await initNftList(); }}
        >
            <List list={nftList} isLoading={isLoading}>
                <div className="flex flex-col gap-2">
                    {nftList.map((item) => {
                        const tokenIdStr = item.tokenId.toString();
                        return (
                            <div
                                key={tokenIdStr}
                                className={cn(
                                    'flex flex-col md:flex-row md:items-start gap-3 md:gap-4',
                                    'p-3 md:p-4 rounded-md',
                                    'border border-border-subtle bg-white/[0.02] hover:bg-bg-overlay transition-colors'
                                )}
                            >
                                {/* TokenId chip */}
                                <button
                                    type="button"
                                    onClick={() => { ensureTicketSvg(item.tokenId); setOpenTicket(tokenIdStr); }}
                                    className={cn(
                                        'inline-flex items-center gap-1.5 px-2.5 py-1 self-start',
                                        'rounded-full text-xs font-mono',
                                        'border border-border-subtle bg-bg-base',
                                        'hover:border-accent-cyan hover:text-accent-cyan transition-colors'
                                    )}
                                >
                                    <TicketIcon size={12} />
                                    <span>TokenId: {tokenIdStr}</span>
                                </button>

                                {/* Number combinations */}
                                <div className="flex-1 min-w-0 flex flex-col gap-2">
                                    {item.numbers.map((ball, bi) => (
                                        <div
                                            key={bi}
                                            className="flex flex-wrap items-center gap-0.5"
                                        >
                                            {ball[0].map((num, i) => (
                                                <Ball
                                                    number={num}
                                                    key={`b-${i}`}
                                                    type="brave"
                                                    isDraw={isBallDraw(item.targetBlocks, num, true)}
                                                />
                                            ))}
                                            {ball[1].map((num, i) => (
                                                <Ball
                                                    number={num}
                                                    key={`u-${i}`}
                                                    type="blue"
                                                    isDraw={isBallDraw(item.targetBlocks, num, true)}
                                                />
                                            ))}
                                            {ball[2].map((num, i) => (
                                                <Ball
                                                    number={num}
                                                    key={`r-${i}`}
                                                    type="red"
                                                    isDraw={isBallDraw(item.targetBlocks, num, false)}
                                                />
                                            ))}
                                        </div>
                                    ))}
                                </div>

                                {/* Status badge */}
                                <div className="self-start">
                                    <BlockStatus
                                        status={getDrawStatus(item.targetBlocks[0])}
                                        hasDetail={true}
                                        toggleDetailShow={() => setOpenStatus(tokenIdStr)}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>

                <div className="mt-4">
                    <PageNav pageCount={pageCount} pageCurrent={pageCurrent} setPageCurrent={setPageCurrent} />
                </div>
            </List>

            {/* Ticket detail modal */}
            <ResponsiveModal
                open={!!openTicket}
                onOpenChange={(v) => !v && setOpenTicket(null)}
                title="Ticket Detail"
            >
                {openTicket && (() => {
                    const item = nftList.find((x) => x.tokenId.toString() === openTicket);
                    if (!item) return null;
                    return (
                        <TicketDetailContent
                            item={item}
                            svgString={ticketSVGs[openTicket]}
                            NFTSVGAddress={NFTSVGAddress}
                            GreatNftContractAddress={GreatNftContractAddress}
                            openSeaUrl={getOpenSeaUrl(chainId, GreatNftContractAddress, openTicket)}
                            isMobile={isMobile}
                            getTokenName={getTokenName}
                        />
                    );
                })()}
            </ResponsiveModal>

            {/* Draw detail modal */}
            <ResponsiveModal
                open={!!openStatus}
                onOpenChange={(v) => !v && setOpenStatus(null)}
                title={openStatus ? `Draw Status · TokenId ${openStatus}` : ''}
            >
                {openStatus && (() => {
                    const item = nftList.find((x) => x.tokenId.toString() === openStatus);
                    if (!item) return null;
                    return (
                        <DrawDetailContent
                            item={item}
                            currentBlock={currentBlock}
                            isMobile={isMobile}
                            getDrawStatus={getDrawStatus}
                            getWinNumbers={getWinNumbers}
                            getDrawDetail={getDrawDetail}
                        />
                    );
                })()}
            </ResponsiveModal>
        </Card>
    );
}
