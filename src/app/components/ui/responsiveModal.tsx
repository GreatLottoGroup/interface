'use client';

import { useContext } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { IsMobileContext } from '@/hooks/mediaQueryContext';

// Centered Dialog on desktop, bottom Sheet on mobile.
// Use this anywhere a modal needs to flip between desktop/mobile presentation.
export default function ResponsiveModal({
    open,
    onOpenChange,
    title,
    children,
    contentClassName,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title?: React.ReactNode;
    children: React.ReactNode;
    contentClassName?: string;
}) {
    const isMobile = useContext(IsMobileContext);

    const srTitle = typeof title === 'string' ? title : 'Dialog';

    if (isMobile) {
        return (
            <Sheet open={open} onOpenChange={onOpenChange}>
                <SheetContent className={contentClassName} srTitle={srTitle}>
                    {title && (
                        <div className="px-4 pt-2 pb-3 border-b border-border-subtle">
                            <h3 className="text-sm font-semibold">{title}</h3>
                        </div>
                    )}
                    <div className="p-4 max-h-[75vh] overflow-y-auto">
                        {children}
                    </div>
                </SheetContent>
            </Sheet>
        );
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className={contentClassName} hasTitle={!!title} srTitle={srTitle}>
                {title && <DialogTitle className="mb-4">{title}</DialogTitle>}
                {children}
            </DialogContent>
        </Dialog>
    );
}
