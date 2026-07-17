'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Rocket, ArrowRight } from 'lucide-react';

import Header from '@/components/header';
import Footer from '@/components/footer';
import { Button } from '@/components/ui/button';
import { Sheet, SheetTrigger, SheetContent } from '@/components/ui/sheet';

import DocsNav from './components/DocsNav';
import './styles/docs.css';

export default function DocsLayout({ children }) {
    const t = useTranslations('Docs');
    const [open, setOpen] = useState(false);

    // /docs has no wallet needs — mirror the homepage shell (Header + Footer),
    // not launch/layout.js (Wagmi providers).
    const topNav = [{ name: 'docs', href: '/docs', title: t('title') }];

    return (
        <div className="min-h-screen flex flex-col">
            <Header navList={topNav}>
                <Link href="/launch/lottery/buy-ticket">
                    <Button variant="primary" size="sm">
                        <Rocket size={14} />
                        {t('launchApp')}
                        <ArrowRight size={14} />
                    </Button>
                </Link>
            </Header>

            <div className="flex-1 w-full mx-auto max-w-7xl px-4 md:px-8">
                {/* Mobile: collapse the doc list into a bottom sheet. */}
                <div className="md:hidden py-3">
                    <Sheet open={open} onOpenChange={setOpen}>
                        <SheetTrigger className="inline-flex items-center gap-2 px-3 py-2 rounded-md text-sm border border-border-subtle text-fg-secondary hover:text-fg hover:bg-bg-overlay transition-colors">
                            {t('contents')}
                        </SheetTrigger>
                        <SheetContent srTitle={t('contents')} className="max-h-[75vh] overflow-y-auto px-4 pb-6">
                            <DocsNav onNavigate={() => setOpen(false)} />
                        </SheetContent>
                    </Sheet>
                </div>

                <div className="flex gap-8 py-2 md:py-4">
                    <aside className="hidden md:block w-60 shrink-0">
                        <div className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto pr-2">
                            <DocsNav />
                        </div>
                    </aside>
                    <main className="min-w-0 flex-1 pb-16">{children}</main>
                </div>
            </div>

            <Footer />
        </div>
    );
}
