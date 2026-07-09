'use client';

import { Coins } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/cn';

/**
 * Small gold "investment" marker for sub-nav tabs whose action deploys capital
 * (lottery open-position, scratchcard mint/manage) rather than plays/spends. A
 * leading Coins glyph in the design-system gold (--warning). Mirrors channelTag's
 * de-emphasized-inline pattern: the visible icon is aria-hidden, the wrapping span
 * carries title + aria-label so the symbol is never a mystery to AT / hover. Pure
 * presentational — no product-namespace coupling; the label comes from the shared
 * Nav namespace so both layouts render an identical hint.
 *
 * @param {{ size?: number, className?: string }} props
 */
export default function InvestmentBadge({ size = 13, className }) {
    const t = useTranslations('Nav');
    const label = t('investmentHint');
    return (
        <span
            data-testid="investment-badge"
            className={cn('inline-flex items-center text-warning', className)}
            title={label}
            aria-label={label}
            role="img"
        >
            <Coins size={size} className="shrink-0" aria-hidden="true" />
        </span>
    );
}
