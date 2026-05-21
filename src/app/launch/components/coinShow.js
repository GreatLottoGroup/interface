'use client';

import Image from 'next/image';
import { Info } from 'lucide-react';

import { GreatCoinDecimals, CoinList, formatAmount, shortAddress } from '@/launch/hooks/globalVars';
import Tooltips from './tooltips';
import { cn } from '@/lib/cn';

// Token color tints — bg + text color carry the token identity.
// All chips share the same subtle border so the outline reads as one segmented pill,
// not as multiple competing lines.
const TINT = {
    success: 'bg-success/15 text-success',
    primary: 'bg-accent-cyan/15 text-accent-cyan',
    info:    'bg-accent-cyan/12 text-accent-cyan',
    warning: 'bg-warning/15 text-warning',
    danger:  'bg-danger/15 text-danger',
    violet:  'bg-accent-violet/15 text-accent-violet',
    dark:    'bg-bg-overlay text-fg-secondary',
};

const VALUE_BASE =
    'inline-flex items-center font-mono text-[0.85rem] leading-none px-2 py-1 ' +
    'border border-border-subtle bg-bg-overlay text-fg ' +
    'rounded-l-md';

const NAME_BASE =
    'inline-flex items-center gap-1 font-mono text-[0.85rem] leading-none px-2 py-1 ' +
    'border border-border-subtle border-l-0 rounded-r-md';

const InfoIcon = () => (
    <Info size={12} className="opacity-50 ml-0.5 align-middle inline" />
);

const _coinShow = (value, isFormat, fixed, coinName, tint, coinIcon, coinAddr, info) => {
    if (value && !isFormat) {
        value = formatAmount(value, CoinList[coinName]?.decimals || GreatCoinDecimals);
    } else {
        value = value?.toString();
    }

    if (fixed > 0) {
        value = Number(value).toFixed(fixed);
    }

    coinIcon = coinIcon || CoinList[coinName]?.icon;
    const tintCls = TINT[tint] || TINT.dark;

    const coinEl = (
        <span className={cn(NAME_BASE, tintCls)}>
            {coinIcon && (
                <Image
                    src={coinIcon}
                    alt={coinName}
                    width={14}
                    height={14}
                    className="rounded-full bg-white/10"
                />
            )}
            {coinName}
            {info && <InfoIcon />}
        </span>
    );

    const valueEl = (
        <span className={cn(VALUE_BASE, !coinName && 'rounded-r-md')}>
            {value}
            {info && <InfoIcon />}
        </span>
    );

    return (
        <span className="inline-flex items-center align-middle whitespace-nowrap">
            {value && (info ? (
                <Tooltips title={info} placement="top">{valueEl}</Tooltips>
            ) : valueEl)}
            {coinName && (coinAddr ? (
                <Tooltips title={coinAddr} placement="top">{coinEl}</Tooltips>
            ) : coinEl)}
        </span>
    );
};

const usd     = (value, isFormat) => amount(value, isFormat, '$');
const eth     = (value, isFormat) => _coinShow(value, isFormat, 5, 'ETH', 'dark');
const dai     = (value, isFormat, coinAddr) => _coinShow(value, isFormat, 2, 'DAI',    'warning', null, coinAddr);
const usdt    = (value, isFormat, coinAddr) => _coinShow(value, isFormat, 2, 'USDT',   'success', null, coinAddr);
const usdc    = (value, isFormat, coinAddr) => _coinShow(value, isFormat, 2, 'USDC',   'primary', null, coinAddr);
const weth    = (value, isFormat, coinAddr) => _coinShow(value, isFormat, 5, 'WETH',   'danger',  null, coinAddr);
const glc     = (value, isFormat, coinAddr) => _coinShow(value, isFormat, 2, 'GLC',    'info',    null, coinAddr);
const gleth   = (value, isFormat, coinAddr) => _coinShow(value, isFormat, 5, 'GLETH',  'info',    null, coinAddr);
const gldc    = (value, isFormat, coinAddr) => _coinShow(value, isFormat, 2, 'GLDC',   'warning',  null, coinAddr);
const glic    = (value, isFormat, coinAddr) => _coinShow(value, isFormat, 2, 'GLIC',   'warning',  null, coinAddr);
const glieth  = (value, isFormat, coinAddr) => _coinShow(value, isFormat, 5, 'GLIETH', 'warning',  null, coinAddr);

const amount = (value, isFormat, coinName, info) => {
    if (coinName) {
        return _coinShow(value, isFormat, 2, coinName, 'dark', null, null, info);
    }
    return _coinShow(value, isFormat, null, null, null, null, null, info);
};

const rate = (value) => _coinShow(value + '%', true);
const gwei = (value) => amount(formatAmount(value, 9), true, 'Gwei');

const coinShow = (coinName, value, isFormat, coinAddr) => {
    switch (coinName) {
        case 'DAI':    return dai(value, isFormat, coinAddr);
        case 'USDC':   return usdc(value, isFormat, coinAddr);
        case 'USDT':   return usdt(value, isFormat, coinAddr);
        case 'WETH':   return weth(value, isFormat, coinAddr);
        case 'GLETH':  return gleth(value, isFormat, coinAddr);
        case 'GLC':    return glc(value, isFormat, coinAddr);
        default:       return amount(value, isFormat, coinName);
    }
};

const address = (addr) => {
    const sAddr = shortAddress(addr);
    return _coinShow(sAddr, true, null, null, null, null, null, addr);
};

const coinIcon = (coinName) => {
    const icon = CoinList[coinName]?.icon;
    return (
        <span
            className={cn(
                'inline-grid place-items-center align-middle mr-1',
                'h-[18px] w-[18px] rounded-full text-[10px] font-mono',
                icon ? 'bg-white' : 'bg-accent-cyan/30 text-bg-base'
            )}
        >
            {icon ? (
                <Image src={icon} alt={coinName} width={18} height={18} className="rounded-full" />
            ) : (
                coinName.slice(0, 1)
            )}
        </span>
    );
};

export {
    dai, usdt, usdc, glc, gldc, glic, glieth,
    usd, eth, gwei, weth, gleth,
    amount, rate, coinShow, address,
    coinIcon,
};
