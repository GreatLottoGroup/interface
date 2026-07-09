'use client';

import { useState, useEffect, useContext } from 'react';
import { useTranslations } from 'next-intl';

import usePrizePool from '@/launch/hooks/contracts/PrizePool';
import useInvestmentPosition from '@/launch/hooks/contracts/InvestmentPosition';
import useDeadline from '@/launch/hooks/deadline';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';
import { formatAmount } from '@/launch/hooks/globalVars';

import { Button } from '@/components/ui/button';
import Metric, { MetricList } from '@/launch/components/metric';
import NftSvgImage from '@/launch/components/NftSvgImage';

// ROI in basis points → percent string. (paidBenefit + poolRemaining) / principal.
function roiPercent(p) {
    if (!p || p.principal <= 0n) return '0.00';
    const bps = (p.paidBenefit + p.poolRemaining) * 10000n / p.principal;
    return (Number(bps) / 100).toFixed(2);
}

function holdingDays(createdAt) {
    if (!createdAt || createdAt <= 0n) return 0;
    const now = BigInt(Math.floor(Date.now() / 1000));
    if (now <= createdAt) return 0;
    return Number((now - createdAt) / 86400n);
}

export default function PositionDetail({ id, onBack, onChanged }) {
    const t = useTranslations('Investment.detail');
    const { claimBenefit, investmentRedeem } = usePrizePool();
    const { getPosition, getPositionSVG } = useInvestmentPosition();
    const { getDeadline } = useDeadline();
    const setGlobalToast = useContext(SetGlobalToastContext);

    const [pos, setPos] = useState(null);
    const [svg, setSvg] = useState(null);
    const [busy, setBusy] = useState(false);

    const refresh = async () => {
        const [p, s] = await Promise.all([
            getPosition(id),
            getPositionSVG(id).catch(() => null),
        ]);
        return { p, s };
    };

    useEffect(() => {
        let alive = true;
        (async () => {
            const { p, s } = await refresh();
            if (!alive) return;
            setPos(p);
            setSvg(s);
        })();
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);

    const onClaim = async () => {
        if (busy || !pos || pos.accruedBenefit <= 0n) return;
        setBusy(true);
        try {
            const tx = await claimBenefit(id);
            if (tx) {
                setGlobalToast({ status: 'success', subTitle: t('toastSubject'), message: t('toastClaimed') });
                const { p, s } = await refresh();
                setPos(p); setSvg(s);
                onChanged?.();
            }
        } catch (e) {
            setGlobalToast({ status: 'error', subTitle: t('toastSubject'), message: e?.shortMessage || e?.message || String(e) });
        } finally {
            setBusy(false);
        }
    };

    const onRedeem = async () => {
        if (busy || !pos) return;
        setBusy(true);
        try {
            const deadline = await getDeadline();
            const tx = await investmentRedeem(id, deadline);
            if (tx) {
                setGlobalToast({ status: 'success', subTitle: t('toastSubject'), message: t('toastRedeemed') });
                onChanged?.();
                onBack?.();
            }
        } catch (e) {
            setGlobalToast({ status: 'error', subTitle: t('toastSubject'), message: e?.shortMessage || e?.message || String(e) });
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="space-y-4">
            <button type="button" onClick={onBack} className="text-xs text-accent-cyan underline">
                {t('back')}
            </button>

            <div className="flex flex-col md:flex-row gap-5">
                <div className="md:w-1/2 rounded-lg border border-border-subtle bg-bg-base p-2 flex items-center justify-center">
                    {svg ? (
                        <NftSvgImage
                            src={`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`}
                            alt={`Position #${id?.toString?.() ?? id}`}
                            aspect="aspect-square"
                            className="max-w-sm"
                        />
                    ) : (
                        <div className="py-12 text-fg-muted text-sm">{t('loadingArtwork')}</div>
                    )}
                </div>

                <div className="md:w-1/2">
                    {pos ? (
                        <MetricList>
                            <Metric label={t('positionId')}>
                                <span className="font-mono text-fg">#{id?.toString?.() ?? String(id)}</span>
                            </Metric>
                            <Metric label={t('status')}>
                                <span className={pos.alive ? 'text-success' : 'text-fg-muted'}>
                                    {pos.alive ? t('alive') : t('frozen')}
                                </span>
                            </Metric>
                            <Metric label={t('principal')}>
                                <span data-testid="position-principal" className="font-mono text-fg">{formatAmount(pos.principal, 18)}</span>
                            </Metric>
                            <Metric label={t('poolRemaining')}>
                                <span className="font-mono text-fg">{formatAmount(pos.poolRemaining, 18)}</span>
                            </Metric>
                            <Metric label={t('accruedBenefit')}>
                                <span className="font-mono text-accent-cyan">{formatAmount(pos.accruedBenefit, 18)}</span>
                            </Metric>
                            <Metric label={t('paidCap')}>
                                <span className="font-mono text-fg">
                                    {formatAmount(pos.paidBenefit, 18)} / {formatAmount(pos.benefitCap, 18)}
                                </span>
                            </Metric>
                            <Metric label={t('holdingDays')}>
                                <span className="font-mono text-fg">{holdingDays(pos.createdAt)}</span>
                            </Metric>
                            <Metric label={t('roi')}>
                                <span className="font-mono text-success">{roiPercent(pos)}%</span>
                            </Metric>
                        </MetricList>
                    ) : (
                        <div className="py-6 text-fg-muted text-sm">{t('loading')}</div>
                    )}

                    <div className="mt-5 flex flex-wrap gap-3">
                        <Button
                            variant="secondary"
                            disabled={busy || !pos || pos.accruedBenefit <= 0n}
                            onClick={onClaim}
                        >
                            {t('claimButton')}
                        </Button>
                        <Button
                            variant="danger"
                            disabled={busy || !pos}
                            onClick={onRedeem}
                        >
                            {t('redeemButton')}
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}
