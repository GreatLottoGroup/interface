'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAccount } from 'wagmi';
import { useTranslations } from 'next-intl';

import useInvestmentPosition from '@/launch/hooks/contracts/InvestmentPosition';
import { formatAmount } from '@/launch/hooks/globalVars';
import { chunkedAll } from '@/launch/scratchcard/lib/rpcChunk';

import PositionDetail from './positionDetail';

function roiPercent(p) {
    if (!p || p.principal <= 0n) return '0.00';
    const bps = (p.paidBenefit + p.poolRemaining) * 10000n / p.principal;
    return (Number(bps) / 100).toFixed(2);
}

export default function MyInvestment({ refreshKey }) {
    const { address } = useAccount();
    const t = useTranslations('Investment.gallery');
    const { getPositionsByOwner, getPositionSVG } = useInvestmentPosition();

    const [ids, setIds] = useState([]);
    const [positions, setPositions] = useState([]);
    const [svgs, setSvgs] = useState({});
    const [selected, setSelected] = useState(null);
    const [loading, setLoading] = useState(true);

    const load = useCallback(async () => {
        if (!address) {
            setIds([]); setPositions([]); setSvgs({});
            return;
        }
        // One read returns ids + positions paired (ids[i] ↔ positions[i]).
        const { ids: idArr, positions: posArr } = await getPositionsByOwner(address, 0n, 20n);
        const svgList = await chunkedAll(idArr, 20, async (id) => {
            try { return await getPositionSVG(id); } catch { return null; }
        });
        const svgMap = {};
        idArr.forEach((id, i) => { svgMap[id.toString()] = svgList[i]; });
        return { idArr, posArr, svgMap };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [address]);

    useEffect(() => {
        let alive = true;
        setLoading(true);
        (async () => {
            try {
                const res = await load();
                if (!alive || !res) { if (alive) setLoading(false); return; }
                setIds(res.idArr);
                setPositions(res.posArr);
                setSvgs(res.svgMap);
            } finally {
                if (alive) setLoading(false);
            }
        })();
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [address, refreshKey]);

    if (selected != null) {
        return (
            <PositionDetail
                id={selected}
                onBack={() => setSelected(null)}
                onChanged={() => {
                    // Reload list silently after a state-changing action.
                    (async () => {
                        const res = await load();
                        if (!res) return;
                        setIds(res.idArr);
                        setPositions(res.posArr);
                        setSvgs(res.svgMap);
                    })();
                }}
            />
        );
    }

    if (loading) {
        return <p className="text-sm text-fg-muted">{t('loading')}</p>;
    }

    if (!address) {
        return <p className="text-sm text-fg-muted">{t('connect')}</p>;
    }

    if (ids.length === 0) {
        return <p className="text-sm text-fg-muted">{t('empty')}</p>;
    }

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {ids.map((id, i) => {
                const key = id.toString();
                const p = positions[i];
                const svg = svgs[key];
                return (
                    <button
                        key={key}
                        type="button"
                        onClick={() => setSelected(id)}
                        className="text-left rounded-lg border border-border-subtle bg-bg-base p-3 hover:border-accent-cyan transition-colors"
                    >
                        <div className="aspect-square rounded-md overflow-hidden bg-bg-overlay flex items-center justify-center">
                            {svg ? (
                                <img
                                    alt={`Position #${key}`}
                                    className="w-full h-full object-contain"
                                    src={`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`}
                                />
                            ) : (
                                <span className="text-fg-muted text-xs">#{key}</span>
                            )}
                        </div>
                        <div className="mt-2 flex items-center justify-between">
                            <span className="font-mono text-xs text-fg-secondary">#{key}</span>
                            <span
                                className={
                                    'px-2 py-0.5 rounded text-[0.6rem] uppercase tracking-wider ' +
                                    (p?.alive ? 'text-success border border-success/30' : 'text-fg-muted border border-border-subtle')
                                }
                            >
                                {p?.alive ? t('alive') : t('frozen')}
                            </span>
                        </div>
                        {p && (
                            <div className="mt-1 flex items-center justify-between text-xs">
                                <span className="text-fg-muted font-mono">{formatAmount(p.principal, 18)}</span>
                                <span className="text-success font-mono">{t('roi')} {roiPercent(p)}%</span>
                            </div>
                        )}
                    </button>
                );
            })}
        </div>
    );
}
