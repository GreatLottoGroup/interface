'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

// Map historical MUI variants/colors used by call-sites onto the new Button variants.
const VARIANT_MAP = {
    contained: 'primary',
    outlined:  'secondary',
    text:      'ghost',
};

const COLOR_OVERRIDE = {
    error:     'danger',
    danger:    'danger',
    secondary: 'secondary',
    inherit:   'ghost',
};

const SIZE_MAP = {
    small:  'sm',
    medium: 'md',
    large:  'lg',
};

export default function WriteBtn({
    children,
    action,
    isLoading,
    variant,
    color,
    size,
    className,
    hasLoadingProgress = true,
    disabled = false,
    dataTestId,
}) {
    const [cooldown, setCooldown] = useState(false);

    const setPause = () => {
        setCooldown(true);
        setTimeout(() => setCooldown(false), 3000);
    };

    let resolvedVariant = VARIANT_MAP[variant] || variant || 'primary';
    if (color && COLOR_OVERRIDE[color]) {
        resolvedVariant = COLOR_OVERRIDE[color];
    }
    const resolvedSize = SIZE_MAP[size] || size || 'md';

    const isDisabled = isLoading || cooldown || disabled;

    return (
        <Button
            variant={resolvedVariant}
            size={resolvedSize}
            disabled={isDisabled}
            data-testid={dataTestId}
            onClick={() => {
                if (isDisabled) return;
                setPause();
                action?.();
            }}
            className={cn('relative', className)}
        >
            <span className={cn('inline-flex items-center gap-2', isLoading && hasLoadingProgress && 'pr-5')}>
                {children}
                {isLoading && <span aria-hidden>...</span>}
            </span>
            {isLoading && hasLoadingProgress && (
                <Loader2
                    size={16}
                    className="absolute right-2 top-1/2 -translate-y-1/2 animate-spin"
                />
            )}
        </Button>
    );
}
