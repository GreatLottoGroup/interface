'use client';

import { Loader2 } from 'lucide-react';

export default function List({ children, list, isLoading }) {
    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-6 text-fg-muted">
                <Loader2 size={22} className="animate-spin" />
            </div>
        );
    }

    if (!list || list.length === 0) {
        return (
            <div className="py-6 text-center text-sm text-fg-secondary">
                No Data
            </div>
        );
    }

    return (
        <div className="flex flex-col items-stretch gap-3">
            {children}
        </div>
    );
}
