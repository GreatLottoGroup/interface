'use client';

import { useContext, useState } from 'react';
import Image from 'next/image';
import { Settings as GearIcon, Check } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { LocaleContext, SwitchLocaleContext } from '../hooks/localeContext';
import { locales } from '../hooks/i18nLocale';
import { IsMobileContext } from '@/hooks/mediaQueryContext';

import { Button } from '@/components/ui/button';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Sheet, SheetTrigger, SheetContent } from '@/components/ui/sheet';
import { cn } from '@/lib/cn';

export default function Setting() {

    const locale = useContext(LocaleContext);
    const switchLocale = useContext(SwitchLocaleContext);
    const isMobile = useContext(IsMobileContext);
    const t = useTranslations('Setting');

    const [open, setOpen] = useState(false);

    const content = (
        <div className="flex flex-col">
            <div className="px-3 py-2 border-b border-border-subtle">
                <span className="text-xs uppercase tracking-wider text-fg-muted">
                    {t('select-language')}
                </span>
            </div>
            <ul className="py-1 max-h-[60vh] overflow-y-auto">
                {Object.keys(locales).map((k) => {
                    const active = locale === k;
                    return (
                        <li key={k}>
                            <button
                                type="button"
                                onClick={() => {
                                    switchLocale(k);
                                    setOpen(false);
                                }}
                                className={cn(
                                    'w-full flex items-center gap-3 px-3 py-2.5 text-sm',
                                    'hover:bg-bg-overlay transition-colors',
                                    active && 'text-accent-cyan'
                                )}
                            >
                                <Image
                                    src={`/flag/${k}.svg`}
                                    alt={locales[k]}
                                    width={20}
                                    height={20}
                                    className="rounded-sm shrink-0"
                                />
                                <span className="flex-1 text-left">{locales[k]}</span>
                                {active && <Check size={14} />}
                            </button>
                        </li>
                    );
                })}
            </ul>
        </div>
    );

    const trigger = (
        <Button
            variant="secondary"
            size="icon"
            aria-label={t('global-settings')}
            className="!h-9 !w-9 !min-h-9 !min-w-9"
        >
            <GearIcon size={16} />
        </Button>
    );

    if (isMobile) {
        return (
            <Sheet open={open} onOpenChange={setOpen}>
                <SheetTrigger asChild>{trigger}</SheetTrigger>
                <SheetContent srTitle={t('select-language')}>{content}</SheetContent>
            </Sheet>
        );
    }

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>{trigger}</PopoverTrigger>
            <PopoverContent className="w-60 p-0">{content}</PopoverContent>
        </Popover>
    );
}
