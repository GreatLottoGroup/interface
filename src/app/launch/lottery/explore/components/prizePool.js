'use client';

import { useState, useEffect } from 'react'
import { formatUnits } from 'viem'

import usePrizePool from '@/launch/hooks/contracts/PrizePool'
import Card from '@/launch/components/card'
import Metric, { MetricList } from '@/launch/components/metric'

const GLC_DECIMALS = 18
const fmt = (v) => `${Number(formatUnits(BigInt(v ?? 0), GLC_DECIMALS)).toLocaleString()} GLC`

/**
 * Instant-draw prize pools (single-track GLC): normal pool, rolling (jackpot)
 * pool, and aggregate outstanding debt. Block-pool / ETH concepts removed.
 */
export default function PrizePool() {
    const { getNormalPoolBalance, getRollingPoolBalance, getTotalDebt } = usePrizePool()

    const [normal, setNormal] = useState(0n)
    const [rolling, setRolling] = useState(0n)
    const [totalDebt, setTotalDebt] = useState(0n)

    const initInfo = async () => {
        try { setNormal(BigInt((await getNormalPoolBalance()) ?? 0)) } catch { /* ignore */ }
        try { setRolling(BigInt((await getRollingPoolBalance()) ?? 0)) } catch { /* ignore */ }
        try { setTotalDebt(BigInt((await getTotalDebt()) ?? 0)) } catch { /* ignore */ }
    }

    useEffect(() => {
        initInfo()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    return (
        <Card title="Prize Pool" reload={initInfo}>
            <MetricList>
                <Metric label="Normal Pool">{fmt(normal)}</Metric>
                <Metric label="Rolling Pool">{fmt(rolling)}</Metric>
                <Metric label="Total Debt">{fmt(totalDebt)}</Metric>
            </MetricList>
        </Card>
    )
}
