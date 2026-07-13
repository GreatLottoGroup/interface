'use client';

import { useState, useEffect, useRef, useContext } from 'react';
import { useTranslations } from 'next-intl';
import { useAccount, useChainId } from 'wagmi';

import { parseAmount, isTestEnv } from '@/launch/hooks/globalVars';
import useAddress from '@/launch/hooks/address';
import useCoin from '@/launch/hooks/coin';
import useGreatLottoCoin from '@/launch/hooks/contracts/GreatLottoCoin';
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext';

import Card from '@/launch/components/card';
import AssetAddress from '@/launch/components/assetAddress';
import Metric, { MetricList } from '@/launch/components/metric';
import { coinShow } from '@/launch/components/coinShow';
import WriteBtn from '@/launch/components/writeBtn';
import { Button } from '@/components/ui/button';
import MyCoinBase from '@/launch/components/myCoinBase';

// 测试水龙头常量。GLC 直接经 mintFor 铸给当前钱包（仅测试链）；USDC 无 mint 入口，
// 引导到 Circle 官方水龙头（跨链领测试 USDC）。
const FAUCET_GLC_AMOUNT = '10000';
const CIRCLE_USDC_FAUCET_URL = 'https://console.circle.com/faucet';

function BalanceRow({ name, balance }) {
    // `balance` is a RAW wei bigint from getBalance. coinShow(coinName, value) with isFormat
    // OMITTED scales it by the coin's decimals (formatAmount). Passing isFormat=true means "value
    // is ALREADY in human units" → coinShow skips decimals and renders raw wei as a JS number →
    // Number(1e25).toFixed(2) === "1e+25" (the bug this row used to show for GLC).
    return (
        <Metric label={name}>
            <span
                data-testid={`wallet-balance-${name}`}
                className="font-mono text-sm tabular-nums text-fg"
            >
                {coinShow(name, balance)}
            </span>
        </Metric>
    );
}

export default function MinePage() {
    const t = useTranslations('Mine.walletBalances');
    const { address: accountAddress, isConnected } = useAccount();
    const chainId = useChainId();
    const { CoinList, addressPackage, GreatCoinContractAddress } = useAddress();
    const { getBalance } = useCoin();
    const { mintFor, isLoading: isMinting, isPending: isMintPending } = useGreatLottoCoin(GreatCoinContractAddress);
    const setGlobalToast = useContext(SetGlobalToastContext);

    const [walletBalances, setWalletBalances] = useState({});
    const mountedRef = useRef(true);

    const tokenNames = Object.keys(CoinList).filter((n) => CoinList[n].address);
    const showFaucet = isTestEnv(chainId);

    // `fresh:true` forces a staleTime:0 re-read (bypasses the 60s balance cache) — used right
    // after a faucet mint so the WALLET BALANCES card reflects the new balance immediately.
    const refresh = async ({ fresh = false } = {}) => {
        if (!isConnected || !accountAddress) return;
        try {
            const next = {};
            for (const name of tokenNames) {
                next[name] = await getBalance(accountAddress, CoinList[name].address, { fresh });
            }
            if (!mountedRef.current) return;
            setWalletBalances(next);
        } catch (e) {
            if (!mountedRef.current) return;
            setGlobalToast({ status: 'error', subTitle: 'balance', message: String(e?.message ?? e) });
        }
    };

    const glcFaucetExecute = async () => {
        if (!accountAddress || !GreatCoinContractAddress) return;
        const tx = await mintFor(accountAddress, parseAmount(FAUCET_GLC_AMOUNT));
        if (tx) await refresh({ fresh: true });
    };

    useEffect(() => {
        mountedRef.current = true;
        refresh();
        return () => { mountedRef.current = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountAddress, isConnected, addressPackage]);

    return (
        <div className="py-2 grid gap-5 md:grid-cols-2">
            <Card title={t('title')} reload={refresh}>
                <AssetAddress
                    label="GLC"
                    address={GreatCoinContractAddress}
                    watch={{ symbol: 'GLC', decimals: CoinList.GLC?.decimals, image: '/logo-coin-wallet.svg' }}
                />
                {tokenNames.length === 0 ? (
                    <div className="py-4 text-sm text-fg-muted">
                        {t('noTokens')}
                    </div>
                ) : (
                    <MetricList>
                        {tokenNames.map((name) => (
                            <BalanceRow
                                key={name}
                                name={name}
                                balance={walletBalances[name]}
                            />
                        ))}
                    </MetricList>
                )}

                {showFaucet && (
                    <div className="mt-4 pt-4 border-t border-white/[0.06] flex flex-col gap-2">
                        <span className="text-xs uppercase tracking-wider text-fg-muted">
                            {t('faucet.title')}
                        </span>
                        <div className="flex flex-wrap gap-2">
                            {GreatCoinContractAddress && (
                                <WriteBtn
                                    action={glcFaucetExecute}
                                    isLoading={isMinting || isMintPending}
                                    variant="secondary"
                                    size="sm"
                                    dataTestId="faucet-glc"
                                >
                                    {t('faucet.glc', { amount: Number(FAUCET_GLC_AMOUNT).toLocaleString('en-US') })}
                                </WriteBtn>
                            )}
                            <Button asChild variant="secondary" size="sm">
                                <a
                                    href={CIRCLE_USDC_FAUCET_URL}
                                    target="_blank"
                                    rel="noreferrer noopener"
                                    data-testid="faucet-usdc"
                                >
                                    {t('faucet.usdc')}
                                </a>
                            </Button>
                        </div>
                    </div>
                )}
            </Card>

            <MyCoinBase />
        </div>
    );
}
