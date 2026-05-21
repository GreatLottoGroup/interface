'use client';

import { useState, useEffect, useRef, useContext } from 'react'
import { useAccount } from 'wagmi'

import { InvestmentMinDepositAssets, InvestmentMinDepositAssetsByEth } from '@/launch/hooks/globalVars'
import usePrizePool from '@/launch/hooks/contracts/PrizePool'
import useInvestmentCoinBase from '@/launch/hooks/contracts/base/InvestmentCoinBase'
import useAddress from '@/launch/hooks/address'

import Card from '@/launch/components/card'
import WriteBtn from '@/launch/components/writeBtn'
import Metric, { MetricList } from '@/launch/components/metric'
import Select from '@/components/ui/select'
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext'

import { PayCoin, usePayCoin } from '@/launch/lottery/issue/components/payCoin'
import { glic, usd, glieth, eth } from '@/launch/components/coinShow'
import { cn } from '@/lib/cn'

const inputCls = cn(
    'h-10 px-3 rounded-md text-sm font-mono min-w-0',
    'border border-border-subtle bg-bg-overlay text-fg',
    'placeholder:text-fg-muted',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan'
);

export default function Deposit({ isEth, setCurrentBlock }) {
    const { address: accountAddress } = useAccount();
    const setGlobalToast = useContext(SetGlobalToastContext);

    const { InvestmentCoinContractAddress, InvestmentEthContractAddress } = useAddress();
    const coinAddr = isEth ? InvestmentEthContractAddress : InvestmentCoinContractAddress;

    const [prizeByAssets, setPrizeByAssets] = useState(0);
    const [prizeByShare,  setPrizeByShare]  = useState(0);
    const [maxAssets,     setMaxAssets]     = useState(0);
    const [maxShares,     setMaxShares]     = useState(0);

    const [depositAssets, setDepositAssets] = useState(0);
    const [mintShares,    setMintShares]    = useState(0);

    const [amountType, setAmountType] = useState('assets');
    const depositAmountEl = useRef(null);

    const [payCoin, setPayCoin] = useState({});

    const { investmentDeposit, investmentDepositWithSign, isLoading, isPending } = usePrizePool();
    const { maxDeposit, maxMint, previewDeposit, previewMint } = useInvestmentCoinBase(coinAddr);
    const { payExecute } = usePayCoin(payCoin, setPayCoin);

    const initData = async () => {
        setMaxAssets(await maxDeposit());
        setMaxShares(await maxMint());
        setPrizeByAssets(await previewDeposit(1));
        setPrizeByShare(await previewMint(1));
    };

    const updateDepositAssets = async (type, value) => {
        if (!value || value <= 0) {
            if (depositAmountEl.current) depositAmountEl.current.value = '';
            setDepositAssets(0);
            setMintShares(0);
            return;
        }
        if (type === 'assets') {
            if (value > Number(maxAssets)) {
                value = Number(maxAssets);
                depositAmountEl.current.value = value;
            }
            setDepositAssets(value);
            setMintShares(await previewDeposit(value));
        } else {
            if (value > Number(maxShares)) {
                value = Number(maxShares);
                depositAmountEl.current.value = value;
            }
            setMintShares(value);
            setDepositAssets(await previewMint(value));
        }
    };

    const depositExecute = async () => {
        const _min = isEth ? InvestmentMinDepositAssetsByEth : InvestmentMinDepositAssets;
        let depositTx;
        if (depositAssets >= _min && depositAssets <= Number(maxAssets) && payCoin?.name) {
            depositTx = await payExecute(
                () => investmentDeposit(payCoin.address, depositAssets),
                () => investmentDepositWithSign(payCoin.address, depositAssets),
                depositAssets
            );
        } else {
            setGlobalToast({ status: 'error', subTitle: 'deposit', message: 'Please enter the correct value' });
        }

        if (depositTx) {
            updateDepositAssets();
            setCurrentBlock();
            initData();
        }
    };

    useEffect(() => {
        initData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountAddress]);

    const fmtAssets = (v) => isEth ? eth(v, true) : usd(v, true);
    const fmtShares = (v) => isEth ? glieth(v, true) : glic(v, true);
    const denomShares = isEth ? 'GLIETH' : 'GLIC';
    const denomAssets = isEth ? 'ETH' : 'USD';

    return (
        <Card title={'Deposit · ' + (isEth ? 'Eth Coin' : 'Standard Coin')} reload={initData}>
            <div className="flex flex-col gap-4">
                <MetricList>
                    <Metric label="Max Deposit">
                        <span className="font-mono text-sm">
                            {fmtAssets(maxAssets)} <span className="text-fg-muted mx-1">/</span> {fmtShares(maxShares)}
                        </span>
                    </Metric>
                    <Metric label="Deposit Prize">
                        <span className="font-mono text-sm flex flex-col items-end gap-0.5">
                            <span>{fmtAssets(prizeByShare)} <span className="text-fg-muted">per {denomShares}</span></span>
                            <span>{fmtShares(prizeByAssets)} <span className="text-fg-muted">per {denomAssets}</span></span>
                        </span>
                    </Metric>
                </MetricList>

                <PayCoin payCoin={payCoin} setPayCoin={setPayCoin} isEth={isEth} setCurrentBlock={setCurrentBlock} />

                <div className="flex flex-col gap-2">
                    <span className="text-xs uppercase tracking-wider text-fg-muted">Deposit amount</span>
                    <div className="grid grid-cols-1 sm:grid-cols-[8rem_minmax(0,1fr)] gap-2">
                        <Select
                            value={amountType}
                            options={[
                                { value: 'assets', label: 'Assets' },
                                { value: 'shares', label: 'Shares' },
                            ]}
                            onChange={(t) => {
                                setAmountType(t);
                                updateDepositAssets(t, depositAmountEl.current?.value);
                            }}
                            sheetTitle="Amount type"
                        />
                        <input
                            ref={depositAmountEl}
                            type="number"
                            placeholder="Amount"
                            className={inputCls}
                            onChange={(e) => updateDepositAssets(amountType, e.target.value)}
                        />
                    </div>
                    <WriteBtn
                        action={depositExecute}
                        isLoading={isLoading || isPending}
                        variant="primary"
                        size="lg"
                        className="w-full md:w-auto md:self-end md:min-w-[220px]"
                    >
                        Deposit ({depositAssets} {payCoin?.name || ''})
                    </WriteBtn>
                </div>

                <div className="text-sm text-fg-secondary">
                    {amountType === 'assets' ? (
                        <>Share: <span className="font-mono">{fmtShares(mintShares)}</span></>
                    ) : (
                        <>Assets: <span className="font-mono">{fmtAssets(depositAssets)}</span></>
                    )}
                </div>
            </div>
        </Card>
    );
}
