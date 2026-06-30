'use client';

import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef<
    React.ComponentRef<typeof DialogPrimitive.Overlay>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
    <DialogPrimitive.Overlay
        ref={ref}
        className={cn(
            'fixed inset-0 z-50 bg-black/60 backdrop-blur-sm',
            'data-[state=open]:animate-in data-[state=closed]:animate-out',
            'data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0',
            className
        )}
        {...props}
    />
));
DialogOverlay.displayName = 'DialogOverlay';

export const DialogContent = React.forwardRef<
    React.ComponentRef<typeof DialogPrimitive.Content>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
        // Accessible label. Radix requires every Dialog.Content to contain a Dialog.Title.
        // When consumers render their own visible <DialogTitle>, leave this unset and pass
        // hasTitle so we skip the sr-only fallback (avoids a duplicate title).
        srTitle?: string;
        hasTitle?: boolean;
    }
>(({ className, children, srTitle, hasTitle, ...props }, ref) => (
    <DialogPrimitive.Portal>
        <DialogOverlay />
        <DialogPrimitive.Content
            ref={ref}
            className={cn(
                'fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2',
                'w-[min(95vw,640px)] max-h-[85vh] overflow-y-auto',
                'rounded-lg border border-border-subtle bg-bg-elevated shadow-2xl',
                'p-5 md:p-6',
                'data-[state=open]:animate-in data-[state=closed]:animate-out',
                'data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0',
                'data-[state=open]:zoom-in-95 data-[state=closed]:zoom-out-95',
                'duration-200',
                className
            )}
            {...props}
        >
            {!hasTitle && (
                <DialogPrimitive.Title className="sr-only">
                    {srTitle ?? 'Dialog'}
                </DialogPrimitive.Title>
            )}
            {children}
            <DialogPrimitive.Close
                aria-label="Close"
                className={cn(
                    'absolute right-3 top-3 h-8 w-8 grid place-items-center rounded-md',
                    'text-fg-secondary hover:text-fg hover:bg-bg-overlay transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan'
                )}
            >
                <X size={16} />
            </DialogPrimitive.Close>
        </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
));
DialogContent.displayName = 'DialogContent';

export const DialogTitle = React.forwardRef<
    React.ComponentRef<typeof DialogPrimitive.Title>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
    <DialogPrimitive.Title
        ref={ref}
        className={cn('text-base font-semibold leading-none tracking-tight pr-8', className)}
        {...props}
    />
));
DialogTitle.displayName = 'DialogTitle';

export const DialogDescription = React.forwardRef<
    React.ComponentRef<typeof DialogPrimitive.Description>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
    <DialogPrimitive.Description
        ref={ref}
        className={cn('text-sm text-fg-secondary', className)}
        {...props}
    />
));
DialogDescription.displayName = 'DialogDescription';
