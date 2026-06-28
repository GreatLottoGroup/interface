'use client';
import { cn } from '@/lib/cn'

export default function BrandLogo({ size = 32, className }) {
    return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
            src="/logo-mark.svg"
            alt="Great Lotto"
            width={size}
            height={size}
            className={cn('select-none', className)}
            draggable={false}
        />
    )
}
