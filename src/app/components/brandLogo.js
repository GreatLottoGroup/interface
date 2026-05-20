'use client';
import Image from 'next/image'
import { cn } from '@/lib/cn'

export default function BrandLogo({ size = 32, className }) {
    return (
        <Image
            src="/logo@2x.png"
            alt="Great Lotto"
            width={size}
            height={size}
            className={cn('rounded-md', className)}
            priority
        />
    )
}
