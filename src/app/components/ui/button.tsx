import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';

const buttonVariants = cva(
    'inline-flex items-center justify-center gap-2 shrink-0 box-border whitespace-nowrap rounded-md font-semibold uppercase tracking-[0.12em] transition-all ' +
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ' +
    'disabled:opacity-50 disabled:pointer-events-none',
    {
        variants: {
            variant: {
                primary:
                    'bg-gradient-to-br from-accent-cyan to-[#4CC9F0] text-[#0A0E1A] ' +
                    'shadow-[0_4px_12px_rgba(0,229,255,0.2)] ' +
                    'hover:-translate-y-px hover:shadow-glowCyan',
                secondary:
                    'bg-bg-overlay text-fg border border-border-strong ' +
                    'hover:border-accent-cyan hover:text-accent-cyan hover:shadow-glowCyan',
                ghost:
                    'bg-transparent text-fg-secondary border border-border-subtle ' +
                    'hover:text-fg hover:border-border-strong',
                danger:
                    'bg-danger/10 text-danger border border-danger/30 ' +
                    'hover:bg-danger/15 hover:border-danger',
            },
            size: {
                sm:   'h-8 min-h-8 px-3 text-[0.7rem]',
                md:   'h-10 min-h-10 px-4 text-[0.75rem]',
                lg:   'h-12 min-h-12 px-6 text-[0.8rem]',
                icon: 'h-10 w-10 min-h-10 min-w-10 aspect-square p-0',
            },
        },
        defaultVariants: {
            variant: 'primary',
            size: 'md',
        },
    }
);

export interface ButtonProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement>,
        VariantProps<typeof buttonVariants> {
    asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant, size, asChild = false, ...props }, ref) => {
        const Comp = asChild ? Slot : 'button';
        return (
            <Comp
                ref={ref}
                className={cn(buttonVariants({ variant, size }), className)}
                {...props}
            />
        );
    }
);
Button.displayName = 'Button';

export { buttonVariants };
