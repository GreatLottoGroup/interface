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

// Insert a thousands separator into the integer part of a plain decimal string,
// preserving any fractional part and sign. Non-numeric strings (e.g. shortened
// addresses routed through address(), or ranges) fail the regex and pass through
// untouched, so grouping never corrupts a non-amount value.
const groupThousands = (str) => {
    if (typeof str !== 'string' || !/^-?\d+(\.\d+)?$/.test(str)) return str;
    const neg = str.startsWith('-');
    const [intPart, decPart] = (neg ? str.slice(1) : str).split('.');
    const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + grouped + (decPart != null ? '.' + decPart : '');
};

const _coinShow = (value, isFormat, fixed, coinName, tint, coinIcon, coinAddr, info) => {
    if (value && !isFormat) {
        value = formatAmount(value, CoinList[coinName]?.decimals || GreatCoinDecimals);
    } else {
        value = value?.toString();
    }

    if (fixed > 0) {
        // A not-yet-loaded balance arrives as undefined/null → Number(undefined) is NaN and
        // NaN.toFixed(2) === "NaN" (the "NaN GLC / NaN USDC" the WALLET BALANCES card showed
        // before the async read resolved). Fall back to 0 so an unloaded amount renders "0.00",
        // matching a genuine zero balance. Addresses/ranges never reach here (they pass fixed=null).
        const n = Number(value);
        value = (Number.isFinite(n) ? n : 0).toFixed(fixed);
    }

    value = groupThousands(value);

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
                    className="rounded-full"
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
const usdc    = (value, isFormat, coinAddr) => _coinShow(value, isFormat, 2, 'USDC',   'primary', null, coinAddr);
const glc     = (value, isFormat, coinAddr) => _coinShow(value, isFormat, 2, 'GLC',    'info',    null, coinAddr);

// `fixed` overrides the decimal places (default 2 for a labeled amount, unrounded otherwise).
// Tiny native amounts — e.g. the Pyth entropy fee (~0.00005 ETH) — need more places than 2,
// which would collapse them to "0.00".
const amount = (value, isFormat, coinName, info, fixed) => {
    if (coinName) {
        return _coinShow(value, isFormat, fixed ?? 2, coinName, 'dark', null, null, info);
    }
    return _coinShow(value, isFormat, fixed ?? null, null, null, null, null, info);
};

const coinShow = (coinName, value, isFormat, coinAddr) => {
    switch (coinName) {
        case 'USDC':   return usdc(value, isFormat, coinAddr);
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
                'inline-grid place-items-center align-middle mr-2',
                'h-[18px] w-[18px] rounded-full text-[10px] font-mono',
                icon ? '' : 'bg-accent-cyan/30 text-primary'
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
    glc,
    usd,
    usdc,
    amount, coinShow, address,
    coinIcon,
    groupThousands,
};
