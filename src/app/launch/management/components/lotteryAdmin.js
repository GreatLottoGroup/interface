'use client';

import { useState, useRef } from 'react'
import { isAddress } from 'viem'
import { useTranslations } from 'next-intl'

import useInvestmentPosition from '@/launch/hooks/contracts/InvestmentPosition'

import Card from '@/launch/components/card'
import { address as fmtAddress } from '@/launch/components/coinShow'
import { GreatCoinDecimals, formatAmount } from '@/launch/hooks/globalVars'
import { cn } from '@/lib/cn'
import { inputField } from '@/launch/components/inputStyles'

const inputCls = cn(inputField, 'flex-1');

const PAGE_LIMIT = 20n; // getPositionsByOwner 单页上限（合约 limit ≤ 20）

// 管理员视角：按 OWNER 地址列出投资仓位（NFT 仓位池）。
// 注意：InvestmentPosition 只有 owner 维度枚举（getPositionsByOwner），
// 链上没有全局「所有仓位」枚举，所以这里是「输入地址 → 加载」设计，不臆造全局列表。
export default function LotteryAdmin() {

    const t = useTranslations('Management.lotteryAdmin');
    const ownerEl = useRef(null);

    const [owner, setOwner] = useState('');
    const [rows, setRows] = useState([]);
    const [loaded, setLoaded] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    const { getPositionsByOwner } = useInvestmentPosition();

    const load = async () => {
        const addr = ownerEl.current?.value?.trim();
        if (!isAddress(addr)) return;
        setBusy(true);
        setError(null);
        try {
            // 从 offset=0 起按 20 一页翻完该 owner 的全部仓位
            const all = [];
            let offset = 0n;
            // 安全上限：避免极端情况下死循环（单 owner 仓位极多时仍可分页拉完）
            for (let guard = 0; guard < 100; guard++) {
                const { ids, positions } = await getPositionsByOwner(addr, offset, PAGE_LIMIT);
                for (let i = 0; i < ids.length; i++) {
                    all.push({ id: ids[i], position: positions[i] });
                }
                if (ids.length < Number(PAGE_LIMIT)) break;
                offset += PAGE_LIMIT;
            }
            setOwner(addr);
            setRows(all);
            setLoaded(true);
        } catch (e) {
            console.error(e);
            setError(e?.shortMessage || e?.message || 'Failed to load positions');
            setRows([]);
            setLoaded(true);
        } finally {
            setBusy(false);
        }
    };

    const fmt = (v) => `${formatAmount(v ?? 0n, GreatCoinDecimals)} GLC`;

    return (
        <Card title={t('title')}>
            <div className="flex flex-col gap-4">
                <div className="flex flex-wrap gap-2">
                    <input
                        ref={ownerEl}
                        type="text"
                        placeholder={t('ownerPlaceholder')}
                        className={inputCls}
                    />
                    <button
                        type="button"
                        onClick={load}
                        disabled={busy}
                        className={cn(
                            'h-10 px-4 rounded-md text-sm border border-border-subtle bg-bg-base text-fg',
                            'hover:bg-bg-overlay transition-colors whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none'
                        )}
                    >
                        {t('loadOwner')}
                    </button>
                </div>

                {error && (
                    <div className="py-3 px-3 text-xs text-warning bg-warning/10 border border-warning/30 rounded-md">
                        {error}
                    </div>
                )}

                <div className="overflow-x-auto -mx-1">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-border-subtle">
                                <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">{t('colId')}</th>
                                <th className="text-left text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">{t('colOwner')}</th>
                                <th className="text-right text-xs font-medium text-fg-muted uppercase tracking-wider px-2 py-2">{t('colShares')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(loaded && rows.length === 0) && (
                                <tr>
                                    <td colSpan={3} className="px-2 py-4 text-center text-fg-muted">
                                        {t('empty')}
                                    </td>
                                </tr>
                            )}
                            {rows.map((item) => (
                                <tr
                                    key={item.id.toString()}
                                    className={cn('border-b border-white/[0.04] last:border-b-0 hover:bg-bg-overlay')}
                                >
                                    <td className="px-2 py-2 font-mono">#{item.id.toString()}</td>
                                    <td className="px-2 py-2">{fmtAddress(owner)}</td>
                                    <td className="px-2 py-2 font-mono text-right">{fmt(item.position?.principal)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </Card>
    );
}
