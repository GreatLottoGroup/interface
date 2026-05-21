'use client';

import { useState, useEffect, useRef, useContext } from 'react'

import { parseAmount } from '@/launch/hooks/globalVars'
import useDaoCoin from '@/launch/hooks/contracts/DaoCoin'
import useInvestmentCoin from '@/launch/hooks/contracts/InvestmentCoin'
import useInvestmentEth from '@/launch/hooks/contracts/InvestmentEth'

import Card from '@/launch/components/card'
import WriteBtn from '@/launch/components/writeBtn'
import { usd, eth } from '@/launch/components/coinShow'
import { SetGlobalToastContext } from '@/launch/hooks/globalToastContext'
import { cn } from '@/lib/cn'

const inputCls = cn(
    'h-10 px-3 rounded-md text-sm font-mono min-w-0',
    'border border-border-subtle bg-bg-overlay text-fg',
    'placeholder:text-fg-muted',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan'
);

const sectionTitleCls = 'text-[0.78rem] font-semibold uppercase tracking-[0.18em] text-fg leading-none mt-4 mb-2 first:mt-0';

export default function GovCoinManagement() {

    const { getInitialPrice: getInitialPriceDao, changeInitialPrice: changeInitialPriceDao, isLoading: isLoadingDao, isPending: isPendingDao } = useDaoCoin();
    const { getInitialPrice: getInitialPriceICoin, changeInitialPrice: changeInitialPriceICoin, isLoading: isLoadingICoin, isPending: isPendingICoin } = useInvestmentCoin();
    const { getInitialPrice: getInitialPriceIEth, changeInitialPrice: changeInitialPriceIEth, isLoading: isLoadingIEth, isPending: isPendingIEth } = useInvestmentEth();

    const [initialPriceDao,    setInitialPriceDao]    = useState(0);
    const [initialPriceDaoEth, setInitialPriceDaoEth] = useState(0);
    const [initialPriceICoin,  setInitialPriceICoin]  = useState(0);
    const [initialPriceIEth,   setInitialPriceIEth]   = useState(0);

    const initialPriceDaoEl    = useRef(null);
    const initialPriceDaoEthEl = useRef(null);
    const initialPriceICoinEl  = useRef(null);
    const initialPriceIEthEl   = useRef(null);

    const setGlobalToast = useContext(SetGlobalToastContext);

    const initData = async () => {
        setInitialPriceDao(await getInitialPriceDao(false));
        setInitialPriceDaoEth(await getInitialPriceDao(true));
        setInitialPriceICoin(await getInitialPriceICoin());
        setInitialPriceIEth(await getInitialPriceIEth());
    };

    const changeInitialPrice = async (func, el, isEth) => {
        let amt = el.current.value;
        amt = parseAmount(amt);
        if (amt <= 0n) {
            setGlobalToast({ status: 'error', subTitle: 'changeInitialPrice', message: 'Please enter the correct value' });
            return;
        }
        const tx = await func(amt, isEth);
        if (tx) {
            el.current.value = '';
            initData();
        }
    };

    useEffect(() => {
        initData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const PriceRow = ({ label, value, isEth, elRef, onChange, isLoading }) => (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 items-start py-1.5">
            <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs uppercase tracking-wider text-fg-muted shrink-0">{label}</span>
                <span>{isEth ? eth(value) : usd(value)}</span>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <input ref={elRef} type="number" placeholder="Initial Price..." className={inputCls} />
                <WriteBtn action={onChange} isLoading={isLoading} variant="secondary" size="md" className="whitespace-nowrap">
                    Change
                </WriteBtn>
            </div>
        </div>
    );

    return (
        <Card title="Gov Coin Initial Price" reload={initData}>
            <div className="flex flex-col">
                <h4 className={sectionTitleCls}>Dao Coin</h4>
                <div className="flex flex-col">
                    <PriceRow
                        label="Initial Price"
                        value={initialPriceDao}
                        isEth={false}
                        elRef={initialPriceDaoEl}
                        onChange={() => changeInitialPrice(changeInitialPriceDao, initialPriceDaoEl, false)}
                        isLoading={isLoadingDao || isPendingDao}
                    />
                    <PriceRow
                        label="Initial Price (Eth)"
                        value={initialPriceDaoEth}
                        isEth={true}
                        elRef={initialPriceDaoEthEl}
                        onChange={() => changeInitialPrice(changeInitialPriceDao, initialPriceDaoEthEl, true)}
                        isLoading={isLoadingDao || isPendingDao}
                    />
                </div>

                <h4 className={sectionTitleCls}>Investment Coin</h4>
                <PriceRow
                    label="Initial Price"
                    value={initialPriceICoin}
                    isEth={false}
                    elRef={initialPriceICoinEl}
                    onChange={() => changeInitialPrice(changeInitialPriceICoin, initialPriceICoinEl, false)}
                    isLoading={isLoadingICoin || isPendingICoin}
                />

                <h4 className={sectionTitleCls}>Investment Eth Coin</h4>
                <PriceRow
                    label="Initial Price"
                    value={initialPriceIEth}
                    isEth={true}
                    elRef={initialPriceIEthEl}
                    onChange={() => changeInitialPrice(changeInitialPriceIEth, initialPriceIEthEl, true)}
                    isLoading={isLoadingIEth || isPendingIEth}
                />
            </div>
        </Card>
    );
}
