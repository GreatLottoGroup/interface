'use client';

import { useState, useRef } from 'react'
import { useTranslations } from 'next-intl'
import { Shuffle, X, Check } from 'lucide-react'

import { GroupBalls, BlueBalls, BraveBalls, RedBalls } from '@/launch/components/balls'
import { BlueCount, BlueMax, RedCount, RedMax, C } from '@/launch/hooks/globalVars'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import { inputField } from '@/launch/components/inputStyles'

const noteCount = (blueBrave, blue, red) => {
    if (blueBrave.length + blue.length >= 6 && red.length >= 1) {
        return C(blue.length, BlueCount - blueBrave.length) * C(red.length, RedCount);
    }
    return 0n;
};

export function sumCount(numberList) {
    let count = 0n;
    for (let i = 0; i < numberList.length; i++) {
        count += noteCount(numberList[i][0], numberList[i][1], numberList[i][2]);
    }
    return count;
}

const range = (n) => {
    const list = [];
    for (let i = 1; i <= n; i++) list.push(i);
    return list;
};

const sortNum = (a, b) => a - b;

const pushUnique = (list, n) => {
    const next = [...list, n];
    return [...new Set(next)].sort(sortNum);
};

// ---------------------------------------------------------------------------
// Pickable ball cell
// ---------------------------------------------------------------------------

const CELL_BASE =
    'inline-flex items-center justify-center shrink-0 box-border ' +
    'h-9 w-9 min-h-9 min-w-9 aspect-square ' +
    'rounded-full text-xs font-mono font-bold leading-none ' +
    'transition-all duration-150 select-none cursor-pointer p-0 ' +
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan';

const CELL_OUTLINE = 'border border-border-strong text-fg-secondary hover:border-accent-cyan hover:text-fg';

// red selected = solid red gradient
const CELL_RED_ON =
    'bg-ball-red text-white border-0 shadow-[0_3px_8px_rgba(201,24,74,0.4),inset_0_-2px_4px_rgba(0,0,0,0.3)]';
// unselected red — neutral outline matching blue, with red hint on hover
const CELL_RED_OFF = 'border border-border-strong text-fg-secondary hover:border-danger hover:text-danger';

// blue selected (regular)
const CELL_BLUE_ON =
    'bg-ball-blue text-white border-0 shadow-[0_3px_8px_rgba(58,134,255,0.4),inset_0_-2px_4px_rgba(0,0,0,0.3)]';
// brave (darker, violet)
const CELL_BRAVE_ON =
    'bg-gradient-to-br from-accent-violet to-[#7C3AED] text-white border-0 shadow-[0_3px_8px_rgba(168,85,247,0.4),inset_0_-2px_4px_rgba(0,0,0,0.3)]';

function PickerCell({ children, onClick, state, type }) {
    let cls;
    if (type === 'red') {
        cls = state === 'on' ? CELL_RED_ON : CELL_RED_OFF;
    } else {
        // blue | brave | off
        cls =
            state === 'blue'  ? CELL_BLUE_ON  :
            state === 'brave' ? CELL_BRAVE_ON :
                                CELL_OUTLINE;
    }
    return (
        <button
            type="button"
            onClick={onClick}
            className={cn(CELL_BASE, cls)}
        >
            {children}
        </button>
    );
}

// ---------------------------------------------------------------------------
// BallSelect
// ---------------------------------------------------------------------------

export function BallSelect({ numberList, setNumberList }) {
    const t = useTranslations('Lottery.buyTicket.balls');

    const [braveList, setBraveList] = useState([]);
    const [blueList,  setBlueList]  = useState([]);
    const [redList,   setRedList]   = useState([]);

    const blueRandomCount = useRef(null);
    const redRandomCount  = useRef(null);

    const blueClick = (val) => {
        if (braveList.includes(val)) {
            // brave -> off
            setBraveList(braveList.filter((i) => i !== val));
        } else if (blueList.includes(val)) {
            // blue -> brave (capped at BlueCount - 1)
            if (braveList.length < BlueCount - 1) {
                setBraveList(pushUnique(braveList, val));
            }
            setBlueList(blueList.filter((i) => i !== val));
        } else {
            // off -> blue
            setBlueList(pushUnique(blueList, val));
        }
    };

    const redClick = (val) => {
        if (redList.includes(val)) {
            setRedList(redList.filter((i) => i !== val));
        } else if (redList.length < RedMax) {
            setRedList(pushUnique(redList, val));
        }
    };

    const addToNumberList = () => {
        const item = [braveList, blueList, redList];
        if (noteCount(...item) > 0n) {
            setNumberList([...numberList, item]);
            setBraveList([]);
            setBlueList([]);
            setRedList([]);
        }
    };

    const randomBall = () => {
        let blue = Number(blueRandomCount.current?.value || BlueCount);
        let red  = Number(redRandomCount.current?.value || RedCount);

        blue = Math.min(Math.max(blue, BlueCount), BlueMax);
        red  = Math.min(Math.max(red,  RedCount),  RedMax);

        if (blueRandomCount.current) blueRandomCount.current.value = blue;
        if (redRandomCount.current)  redRandomCount.current.value  = red;

        setBraveList([]);

        const newBlue = [];
        while (newBlue.length < blue) {
            const n = Math.floor(Math.random() * BlueMax) + 1;
            if (!newBlue.includes(n)) newBlue.push(n);
        }
        setBlueList(newBlue.sort(sortNum));

        const newRed = [];
        while (newRed.length < red) {
            const n = Math.floor(Math.random() * RedMax) + 1;
            if (!newRed.includes(n)) newRed.push(n);
        }
        setRedList(newRed.sort(sortNum));
    };

    const blueBallState = (i) => {
        if (braveList.includes(i)) return 'brave';
        if (blueList.includes(i))  return 'blue';
        return 'off';
    };

    const ballsCount = noteCount(braveList, blueList, redList);

    return (
        <div className="flex flex-col gap-5">
            {/* Picker grids */}
            <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-5">
                {/* Blue picker */}
                <div>
                    <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
                        <h3 className="text-sm font-semibold">
                            {t.rich('pickBlue', { min: BlueCount, c: (chunks) => <span className="text-accent-cyan">{chunks}</span> })}
                            <span className="ml-2 text-xs text-fg-muted font-normal">
                                {t('pickBlueHint', { max: BlueMax })}
                            </span>
                        </h3>
                        <div className="flex gap-2">
                            <Button variant="ghost" size="sm" onClick={() => { setBraveList([]); setBlueList(range(BlueMax)); }}>
                                {t('selectAll')}
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => { setBraveList([]); setBlueList([]); }}>
                                {t('clear')}
                            </Button>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {range(BlueMax).map((i) => (
                            <PickerCell key={i} state={blueBallState(i)} onClick={() => blueClick(i)}>
                                {i}
                            </PickerCell>
                        ))}
                    </div>
                </div>

                {/* Red picker */}
                <div>
                    <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
                        <h3 className="text-sm font-semibold">
                            {t.rich('pickRed', { min: RedCount, c: (chunks) => <span className="text-danger">{chunks}</span> })}
                            <span className="ml-2 text-xs text-fg-muted font-normal">{t('pickRedHint', { max: RedMax })}</span>
                        </h3>
                        <div className="flex gap-2">
                            <Button variant="ghost" size="sm" onClick={() => setRedList(range(RedMax))}>
                                {t('selectAll')}
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => setRedList([])}>
                                {t('clear')}
                            </Button>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {range(RedMax).map((i) => (
                            <PickerCell key={i} type="red" state={redList.includes(i) ? 'on' : 'off'} onClick={() => redClick(i)}>
                                {i}
                            </PickerCell>
                        ))}
                    </div>
                </div>
            </div>

            {/* Random row */}
            <div className="flex flex-wrap items-end gap-3 p-3 rounded-md border border-border-subtle bg-bg-overlay">
                <div className="flex flex-col gap-1.5">
                    <label className="text-xs uppercase tracking-wider text-fg-muted">{t('blueCount')}</label>
                    <input
                        ref={blueRandomCount}
                        type="number"
                        defaultValue={BlueCount}
                        min={BlueCount}
                        max={BlueMax}
                        className={cn(inputField, 'w-20 h-8')}
                    />
                </div>
                <div className="flex flex-col gap-1.5">
                    <label className="text-xs uppercase tracking-wider text-fg-muted">{t('redCount')}</label>
                    <input
                        ref={redRandomCount}
                        type="number"
                        defaultValue={RedCount}
                        min={RedCount}
                        max={RedMax}
                        className={cn(inputField, 'w-20 h-8')}
                    />
                </div>
                <Button variant="secondary" size="sm" onClick={randomBall}>
                    <Shuffle size={14} />
                    <span>{t('random')}</span>
                </Button>
            </div>

            {/* Current selection preview + confirm */}
            <div className={cn(
                'flex flex-wrap items-center gap-3 p-3 rounded-md',
                'border border-border-subtle bg-white/[0.02]'
            )}>
                <div className="flex flex-wrap items-center gap-1 flex-1 min-w-0 min-h-[44px]">
                    {braveList.length === 0 && blueList.length === 0 && redList.length === 0 ? (
                        <span className="text-sm text-fg-muted">{t('previewEmpty')}</span>
                    ) : (
                        <>
                            <BraveBalls numberList={braveList} />
                            <BlueBalls  numberList={blueList} />
                            <RedBalls   numberList={redList} />
                        </>
                    )}
                </div>
                <div className="flex items-center gap-3">
                    <span className="text-xs text-fg-muted">
                        {t('count')} <span className="font-mono text-fg">{ballsCount.toString()}</span>
                    </span>
                    <Button
                        variant="primary"
                        size="sm"
                        disabled={ballsCount === 0n}
                        onClick={addToNumberList}
                    >
                        <Check size={14} />
                        <span>{t('confirm')}</span>
                    </Button>
                </div>
            </div>
        </div>
    );
}

// ---------------------------------------------------------------------------
// BallGroup — confirmed combinations list
// ---------------------------------------------------------------------------

export function BallGroup({ numberList, setNumberList }) {
    const t = useTranslations('Lottery.buyTicket.balls');
    const removeAt = (index) => {
        setNumberList(numberList.filter((_, i) => i !== index));
    };

    if (numberList.length === 0) return null;

    return (
        <div className="rounded-md border border-border-subtle">
            <div className="flex items-center justify-between px-3 py-2 border-b border-border-subtle">
                <span className="text-xs uppercase tracking-wider text-fg-muted">
                    {t('confirmedCombinations')}
                </span>
                <span className="text-xs font-mono text-fg-secondary">
                    {t('groupsCount', { n: numberList.length })}
                </span>
            </div>
            <ul className="divide-y divide-border-subtle/60 max-h-80 overflow-y-auto">
                {numberList.map((item, index) => {
                    const count = noteCount(item[0], item[1], item[2]);
                    return (
                        <li
                            key={index}
                            className="flex items-center gap-3 px-3 py-2 hover:bg-bg-overlay"
                        >
                            <span className="text-xs font-mono text-fg-muted shrink-0 w-6">#{index + 1}</span>
                            <div className="flex-1 min-w-0 flex flex-wrap items-center gap-1">
                                <GroupBalls numberLists={item} />
                            </div>
                            <span className="text-xs text-fg-muted whitespace-nowrap shrink-0">
                                <span className="font-mono text-fg">{count.toString()}</span> {t('notes')}
                            </span>
                            <button
                                type="button"
                                onClick={() => removeAt(index)}
                                aria-label={t('removeAria', { index: index + 1 })}
                                className="h-7 w-7 grid place-items-center rounded text-fg-muted hover:text-danger hover:bg-danger/10 shrink-0"
                            >
                                <X size={14} />
                            </button>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
