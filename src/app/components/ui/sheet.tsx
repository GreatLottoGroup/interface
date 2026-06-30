'use client';

import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { cn } from '@/lib/cn';

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

const SheetOverlay = React.forwardRef<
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
SheetOverlay.displayName = 'SheetOverlay';

export const SheetContent = React.forwardRef<
    React.ComponentRef<typeof DialogPrimitive.Content>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
        // Accessible label. Radix requires a Dialog.Title inside every Content; sheet
        // consumers render a plain heading (not a Radix Title), so we always emit an
        // sr-only Radix Title here to satisfy the requirement without altering layout.
        srTitle?: string;
    }
>(({ className, children, srTitle, ...props }, ref) => (
    <DialogPrimitive.Portal>
        <SheetOverlay />
        <DialogPrimitive.Content
            ref={ref}
            className={cn(
                'fixed bottom-0 inset-x-0 z-50',
                'bg-bg-elevated border-t border-border-subtle',
                'rounded-t-xl',
                'pb-[env(safe-area-inset-bottom)]',
                'data-[state=open]:animate-in data-[state=closed]:animate-out',
                'data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom',
                'duration-200',
                className
            )}
            {...props}
        >
            <DialogPrimitive.Title className="sr-only">
                {srTitle ?? 'Dialog'}
            </DialogPrimitive.Title>
            <div className="mx-auto mt-2 mb-2 h-1 w-10 rounded-full bg-border-strong" />
            {children}
        </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
));
SheetContent.displayName = 'SheetContent';
