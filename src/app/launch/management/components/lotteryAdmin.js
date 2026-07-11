'use client';

import { useState, useEffect, useCallback } from 'react'
import { useTranslations } from 'next-intl'

import useAddress from '@/launch/hooks/address'
import useInvestmentPosition from '@/launch/hooks/contracts/InvestmentPosition'

import Card from '@/launch/components/card'
import NftSvgImage from '@/launch/components/NftSvgImage'
import { address as fmtAddress } from '@/launch/components/coinShow'
import { GreatCoinDecimals, formatAmount } from '@/launch/hooks/globalVars'
import { chunkedAll } from '@/launch/scratchcard/lib/rpcChunk'
import { cn } from '@/lib/cn'

const PAGE_SIZE = 20n; // 每页 20（与合约 owner 分页 MAX_QUERY_LIMIT 同口径）

// 管理员视角：GLOBAL 分页列出全平台所有 live 投资仓位（NFT 仓位池）。
// 经 hook 的 listPositionsPaged 走合约 getPositionsGlobal(offset, limit) 整页查询
// （一次读取取回 ids+positions），再以 totalSupply() 算页数、ownerOf 补 owner。
// 注：ERC721Enumerable 在 burn 时 swap-and-pop 重排全局序号，翻页期间若有仓位被销毁
// 全局序号会漂移（可能跳/漏一条），管理快照场景可接受。
export default function LotteryAdmin() {

    const t = useTranslations('Management.lotteryAdmin');

    const [page, setPage] = useState(0);      // 0-based
    const [total, setTotal] = useState(0n);
    const [rows, setRows] = useState([]);
    const [loaded, setLoaded] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    const { InvestmentPositionContractAddress } = useAddress();
    const { listPositionsPaged, getPositionSVG } = useInvestmentPosition();

    const load = useCallback(async (p) => {
        if (!InvestmentPositionContractAddress) return;
        setBusy(true);
        setError(null);
        try {
            const offset = BigInt(p) * PAGE_SIZE;
            const { total: tot, ids, positions, owners } = await listPositionsPaged(offset, PAGE_SIZE);
            // Batch-prefetch each position's on-chain SVG (chunked to respect free-tier RPC
            // limits) → ready data URI passed to NftSvgImage, so no per-row RPC fan-out fires.
            const svgList = await chunkedAll(ids, 20, async (id) => {
                try { return await getPositionSVG(id); } catch { return null; }
            });
            const mapped = ids.map((id, i) => ({
                id,
                owner: owners[i],
                position: positions[i],
                svgSrc: svgList[i] ? `data:image/svg+xml;base64,${Buffer.from(svgList[i]).toString('base64')}` : null,
            }));
            setTotal(tot);
            setRows(mapped);
            setPage(p);
            setLoaded(true);
        } catch (e) {
            console.error(e);
            setError(e?.shortMessage || e?.message || 'Failed to load positions');
            setRows([]);
            setLoaded(true);
        } finally {
            setBusy(false);
        }
    }, [InvestmentPositionContractAddress, listPositionsPaged, getPositionSVG]);

    // 进页即加载第 0 页；reload 按钮（Card.reload）刷新当前页。
    useEffect(() => { load(0); /* eslint-disable-next-line */ }, [InvestmentPositionContractAddress]);

    const fmt = (v) => `${formatAmount(v ?? 0n, GreatCoinDecimals)} GLC`;

    const totalPages = total > 0n ? Number((total + PAGE_SIZE - 1n) / PAGE_SIZE) : 0;
    const hasPrev = page > 0;
    const hasNext = (BigInt(page) + 1n) * PAGE_SIZE < total;

    return (
        <Card title={t('title')} reload={() => load(page)}>
            <div className="flex flex-col gap-4">
                {error && (
                    <div className="py-3 px-3 text-xs text-warning bg-warning/10 border border-warning/30 rounded-md">
                        {error}
                    </div>
                )}

                <div className="overflow-x-auto -mx-1">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-border-subtle">
                                <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">{t('colPreview')}</th>
                                <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">{t('colId')}</th>
                                <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">{t('colOwner')}</th>
                                <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">{t('colStatus')}</th>
                                <th className="text-right text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">{t('colShares')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(loaded && !busy && rows.length === 0) && (
                                <tr>
                                    <td colSpan={5} className="px-2 py-4 text-center text-fg-muted">
                                        {t('empty')}
                                    </td>
                                </tr>
                            )}
                            {rows.map((item) => (
                                <tr
                                    key={item.id.toString()}
                                    className={cn('border-b border-white/[0.04] last:border-b-0 hover:bg-bg-overlay')}
                                >
                                    <td className="px-2 py-2">
                                        <div className="w-14">
                                            <NftSvgImage
                                                src={item.svgSrc}
                                                alt={`Position #${item.id.toString()}`}
                                                aspect="aspect-square"
                                                testId={`position-nft-image-${item.id.toString()}`}
                                            />
                                        </div>
                                    </td>
                                    <td className="px-2 py-2 font-mono">#{item.id.toString()}</td>
                                    <td className="px-2 py-2">{fmtAddress(item.owner)}</td>
                                    <td className="px-2 py-2">
                                        <span className={cn(
                                            'px-2 py-0.5 rounded text-[0.6rem] uppercase tracking-wider',
                                            item.position?.alive
                                                ? 'text-success border border-success/30'
                                                : 'text-fg-muted border border-border-subtle'
                                        )}>
                                            {item.position?.alive ? t('statusAlive') : t('statusFrozen')}
                                        </span>
                                    </td>
                                    <td className="px-2 py-2 font-mono text-right">{fmt(item.position?.principal)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {(loaded && total > 0n) && (
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-fg-muted">
                            {t('pageInfo', { page: page + 1, pages: totalPages, total: total.toString() })}
                        </span>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => hasPrev && load(page - 1)}
                                disabled={busy || !hasPrev}
                                className={cn(
                                    'h-9 px-3 rounded-md text-sm border border-border-subtle bg-bg-base text-fg',
                                    'hover:bg-bg-overlay transition-colors disabled:opacity-40 disabled:pointer-events-none'
                                )}
                            >
                                {t('prev')}
                            </button>
                            <button
                                type="button"
                                onClick={() => hasNext && load(page + 1)}
                                disabled={busy || !hasNext}
                                className={cn(
                                    'h-9 px-3 rounded-md text-sm border border-border-subtle bg-bg-base text-fg',
                                    'hover:bg-bg-overlay transition-colors disabled:opacity-40 disabled:pointer-events-none'
                                )}
                            >
                                {t('next')}
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </Card>
    );
}
