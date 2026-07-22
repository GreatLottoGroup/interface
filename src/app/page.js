'use client';

import Link from 'next/link'
import { useTranslations, useFormatter } from 'next-intl'
import { ArrowRight, Zap, Lock, FileCode2, Megaphone, Ticket, Sparkles, Rocket } from 'lucide-react'

import Header from './components/header'
import Footer from './components/footer'
import StructuredData from './components/StructuredData'
import { Button } from './components/ui/button'
import { cn } from './lib/cn'

const heroBadgeCls = 'inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-bg-overlay border border-border-subtle text-xs text-fg-secondary font-mono tracking-wider';

const eyebrowCls = 'font-mono text-[0.78rem] uppercase tracking-[0.18em] text-accent-cyan text-center';
const sectionTitleCls = 'text-3xl md:text-4xl font-bold tracking-tight text-center max-w-2xl mx-auto mt-3';
const sectionLeadCls  = 'text-fg-secondary text-center max-w-xl mx-auto mt-3';

function HeroStat({ value, label }) {
    return (
        <div className="rounded-md border border-border-subtle bg-white/[0.02] px-3 py-3 text-center">
            <div className="font-mono text-base md:text-xl font-bold text-fg leading-tight">{value}</div>
            <div className="text-[0.65rem] uppercase tracking-[0.16em] text-fg-muted mt-1">{label}</div>
        </div>
    );
}

function ChainPill({ label, dot }) {
    return (
        <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-bg-overlay border border-border-subtle text-fg-secondary font-mono text-xs">
            <span className={cn('h-2 w-2 rounded-full', dot)} />
            {label}
        </span>
    );
}

function ProductCard({ Icon, eyebrow, title, desc, bullets, ctaLabel, ctaHref, accent = 'cyan' }) {
    const tone = {
        cyan:   { glow: 'rgba(0,229,255,0.22)',  text: 'text-accent-cyan',   border: 'border-accent-cyan/30' },
        violet: { glow: 'rgba(168,85,247,0.22)', text: 'text-accent-violet', border: 'border-accent-violet/30' },
    }[accent] || { glow: 'rgba(0,229,255,0.22)', text: 'text-accent-cyan', border: 'border-accent-cyan/30' };

    return (
        <div
            className={cn('relative overflow-hidden rounded-lg border bg-gradient-to-b from-white/[0.03] to-white/[0.01] p-7', tone.border)}
            style={{ backgroundImage: `radial-gradient(circle at 110% -10%, ${tone.glow}, transparent 65%)` }}
        >
            <div className="flex items-center gap-3 mb-4">
                <div className={cn('h-10 w-10 grid place-items-center rounded-md bg-bg-overlay border', tone.text, tone.border)}>
                    <Icon size={18} />
                </div>
                <span className={cn('font-mono text-[0.7rem] uppercase tracking-[0.16em]', tone.text)}>{eyebrow}</span>
            </div>
            <h3 className="text-xl md:text-2xl font-bold mb-2">{title}</h3>
            <p className="text-fg-secondary text-sm leading-relaxed mb-5">{desc}</p>
            <ul className="space-y-2 text-sm text-fg-secondary mb-6">
                {bullets.map((b, i) => (
                    <li key={i} className="flex gap-2">
                        <span className={cn('font-bold shrink-0', tone.text)}>·</span>
                        <span>{b}</span>
                    </li>
                ))}
            </ul>
            <Link href={ctaHref}>
                <Button variant="primary" size="md">
                    {ctaLabel}
                    <ArrowRight size={14} />
                </Button>
            </Link>
        </div>
    );
}

function FeatureCard({ Icon, title, children, link }) {
    return (
        <div className="rounded-lg border border-border-subtle bg-gradient-to-b from-white/[0.03] to-white/[0.01] backdrop-blur-sm p-6">
            <div className="h-10 w-10 grid place-items-center rounded-md bg-gradient-to-br from-accent-cyan/20 to-accent-violet/20 border border-accent-cyan/25 text-accent-cyan mb-4">
                <Icon size={18} />
            </div>
            <h3 className="text-lg font-semibold mb-2">{title}</h3>
            <p className="text-fg-secondary text-sm leading-relaxed mb-4">{children}</p>
            {link && (
                <a className="inline-flex items-center gap-1 text-accent-cyan text-xs font-mono">
                    {link} <ArrowRight size={12} />
                </a>
            )}
        </div>
    );
}

function FlowStep({ index, title, desc, isLast, stepLabel = 'STEP' }) {
    return (
        <div className="relative rounded-lg border border-border-subtle bg-gradient-to-b from-white/[0.03] to-white/[0.01] p-5">
            <div className="font-mono text-[0.7rem] uppercase tracking-[0.16em] text-accent-cyan mb-2">
                {stepLabel} 0{index}
            </div>
            <h3 className="text-base font-semibold mb-1.5">{title}</h3>
            <p className="text-fg-secondary text-sm leading-snug">{desc}</p>
            {!isLast && (
                <span
                    aria-hidden
                    className="hidden md:inline absolute right-[-14px] top-1/2 -translate-y-1/2 text-accent-cyan text-xl drop-shadow-[0_0_8px_var(--accent-cyan)] z-10"
                >
                    →
                </span>
            )}
        </div>
    );
}

function BigStat({ value, label }) {
    return (
        <div className="bg-bg-elevated p-7 text-center">
            <div className="font-mono text-2xl md:text-4xl font-bold leading-tight bg-gradient-to-br from-accent-cyan to-accent-violet bg-clip-text text-transparent">
                {value}
            </div>
            <div className="text-[0.7rem] uppercase tracking-[0.16em] text-fg-muted mt-2">{label}</div>
        </div>
    );
}

export default function Home() {
    const t = useTranslations('Landing');
    const fmt = useFormatter();
    // m13: locale-aware formatting for hero / stats numbers.
    // These are MOCK placeholder values — when real on-chain reads plug in
    // they pass through the same formatter so the locale shape is correct.
    const usd      = (n) => fmt.number(n, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
    const usdSmall = (n) => fmt.number(n, { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 });
    const nav = [
        { title: t('nav.games'),       name: 'games',       href: '#games' },
        { title: t('nav.how'),         name: 'how',         href: '#how' },
        { title: t('nav.channels'),    name: 'channels',    href: '#channels' },
        { title: t('nav.stats'),       name: 'stats',       href: '#stats' },
        { title: t('nav.docs'),        name: 'docs',        href: '/docs' },
    ];
    return (
        <>
            <StructuredData />
            <Header navList={nav}>
                <Link href="/launch/lottery/buy-ticket">
                    <Button variant="primary" size="sm">
                        <Rocket size={14} />
                        {t('header.launchApp')}
                        <ArrowRight size={14} />
                    </Button>
                </Link>
            </Header>

            <main className="mx-auto max-w-7xl px-4 md:px-8">

                {/* ===== HERO ===== */}
                <section className="py-12 md:py-24 text-center">
                    <div className={heroBadgeCls}>
                        <span className="h-1.5 w-1.5 rounded-full bg-accent-cyan shadow-[0_0_8px_var(--accent-cyan)]" />
                        {t('hero.badge')}
                    </div>
                    <h1 className="mt-6 text-5xl md:text-7xl font-extrabold leading-[1.05] tracking-tight">
                        <span className="bg-gradient-to-b from-white to-fg-muted bg-clip-text text-transparent">{t('hero.titleA')}</span>
                        <br />
                        <span className="bg-gradient-to-br from-accent-cyan to-accent-violet bg-clip-text text-transparent drop-shadow-[0_0_48px_rgba(0,229,255,0.4)]">
                            {t('hero.titleB')}
                        </span>
                    </h1>
                    <p className="mt-5 mx-auto max-w-xl text-base md:text-lg text-fg-secondary leading-relaxed">
                        {t('hero.subtitle')}
                    </p>

                    <div className="mt-8 flex items-center justify-center gap-3 flex-wrap">
                        <Link href="/launch/lottery/buy-ticket">
                            <Button variant="primary" size="lg">
                                <Ticket size={16} />
                                {t('hero.ctaLottery')}
                            </Button>
                        </Link>
                        <Link href="/launch/scratchcard/buy-card">
                            <Button variant="primary" size="lg">
                                <Sparkles size={16} />
                                {t('hero.ctaScratch')}
                            </Button>
                        </Link>
                    </div>

                    <div className="mt-12 grid grid-cols-2 gap-3 max-w-lg mx-auto">
                        <HeroStat value={usd(128540)}      label={t('hero.stats.lotteryPool')} />
                        <HeroStat value={usd(86200)}       label={t('hero.stats.scratchPool')} />
                    </div>

                    <div className="mt-10 flex items-center justify-center gap-3 flex-wrap text-fg-muted text-xs">
                        <span>{t('hero.deployedOn')}</span>
                        <ChainPill label={t('hero.chains.arbitrum')} dot="bg-accent-violet" />
                        <ChainPill label={t('hero.chains.base')}     dot="bg-accent-cyan" />
                        <ChainPill label={t('hero.chains.optimism')} dot="bg-danger" />
                        <ChainPill label={t('hero.chains.unichain')} dot="bg-accent-pink" />
                    </div>
                </section>

                {/* ===== GAMES + WHY ON-CHAIN ===== */}
                <section id="games" className="py-12 md:py-20">
                    <div className={eyebrowCls}>{t('games.eyebrow')}</div>
                    <h2 className={sectionTitleCls}>{t('games.title')}</h2>
                    <p className={sectionLeadCls}>{t('games.lead')}</p>
                    <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-4">
                        <ProductCard
                            Icon={Ticket}
                            eyebrow={t('games.lottery.eyebrow')}
                            accent="cyan"
                            title={t('games.lottery.title')}
                            desc={t('games.lottery.desc')}
                            bullets={[
                                t('games.lottery.bullet1'),
                                t('games.lottery.bullet2'),
                                t('games.lottery.bullet3'),
                            ]}
                            ctaLabel={t('games.lottery.cta')}
                            ctaHref="/launch/lottery/buy-ticket"
                        />
                        <ProductCard
                            Icon={Sparkles}
                            eyebrow={t('games.scratch.eyebrow')}
                            accent="violet"
                            title={t('games.scratch.title')}
                            desc={t('games.scratch.desc')}
                            bullets={[
                                t('games.scratch.bullet1'),
                                t('games.scratch.bullet2'),
                                t('games.scratch.bullet3'),
                            ]}
                            ctaLabel={t('games.scratch.cta')}
                            ctaHref="/launch/scratchcard/buy-card"
                        />
                    </div>

                    <div className="mt-12 md:mt-16">
                        <div className={eyebrowCls}>{t('games.trust.eyebrow')}</div>
                        <h3 className={cn(sectionTitleCls, 'text-2xl md:text-3xl')}>{t('games.trust.title')}</h3>
                        <p className={sectionLeadCls}>{t('games.trust.lead')}</p>
                        <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-4">
                            <FeatureCard Icon={Zap} title={t('games.trust.verifiable.title')} link={t('games.trust.verifiable.link')}>
                                {t('games.trust.verifiable.desc')}
                            </FeatureCard>
                            <FeatureCard Icon={Lock} title={t('games.trust.noncustodial.title')} link={t('games.trust.noncustodial.link')}>
                                {t.rich('games.trust.noncustodial.desc', {
                                    code: (chunks) => <code className="font-mono text-xs">{chunks}</code>,
                                })}
                            </FeatureCard>
                            <FeatureCard Icon={FileCode2} title={t('games.trust.open.title')} link={t('games.trust.open.link')}>
                                {t('games.trust.open.desc')}
                            </FeatureCard>
                        </div>
                    </div>
                </section>

                {/* ===== HOW IT WORKS ===== */}
                <section id="how" className="py-12 md:py-20">
                    <div className={eyebrowCls}>{t('how.eyebrow')}</div>
                    <h2 className={sectionTitleCls}>{t('how.title')}</h2>
                    <p className={sectionLeadCls}>{t('how.lead')}</p>
                    <div className="mt-10 grid grid-cols-1 md:grid-cols-4 gap-4">
                        <FlowStep index={1} title={t('how.step1.title')} desc={t('how.step1.desc')} stepLabel={t('how.step')} />
                        <FlowStep index={2} title={t('how.step2.title')} desc={t('how.step2.desc')} stepLabel={t('how.step')} />
                        <FlowStep index={3} title={t('how.step3.title')} desc={t('how.step3.desc')} stepLabel={t('how.step')} />
                        <FlowStep index={4} title={t('how.step4.title')} desc={t('how.step4.desc')} stepLabel={t('how.step')} isLast />
                    </div>
                </section>

                {/* ===== SALES CHANNELS ===== */}
                <section id="channels" className="py-12 md:py-20">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-10 items-center">
                        <div>
                            <div className="font-mono text-[0.78rem] uppercase tracking-[0.18em] text-accent-cyan">{t('channels.eyebrow')}</div>
                            <h2 className="mt-3 text-3xl md:text-4xl font-bold tracking-tight">
                                {t('channels.title')}
                            </h2>
                            <p className="mt-4 text-fg-secondary leading-relaxed">
                                {t('channels.lead')}
                            </p>
                            <ul className="mt-5 space-y-2.5 text-sm text-fg-secondary">
                                {['bullet1', 'bullet2', 'bullet3', 'bullet4'].map((key) => (
                                    <li key={key} className="flex gap-2">
                                        <span className="text-accent-cyan font-bold shrink-0">✓</span>
                                        <span>
                                            {t.rich(`channels.${key}`, {
                                                code: (chunks) => <code className="font-mono text-xs">{chunks}</code>,
                                            })}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                            <div className="mt-7">
                                <Link href="/launch/channel">
                                    <Button variant="secondary" size="md">
                                        <Megaphone size={14} />
                                        {t('channels.cta')}
                                    </Button>
                                </Link>
                            </div>
                        </div>

                        <div className="rounded-lg bg-[#060912] border border-border-subtle p-5 font-mono text-xs leading-relaxed overflow-x-auto">
                            <div className="flex items-center gap-1.5 pb-3 mb-3 border-b border-border-subtle">
                                <span className="h-2.5 w-2.5 rounded-full bg-[#2a2f3d]" />
                                <span className="h-2.5 w-2.5 rounded-full bg-[#2a2f3d]" />
                                <span className="h-2.5 w-2.5 rounded-full bg-[#2a2f3d]" />
                                <span className="ml-2 text-fg-muted text-[0.7rem]">{t('channels.codeLabel')}</span>
                            </div>
                            <div className="text-fg-muted">// Become a channel in one tx</div>
                            <div><span className="text-[#c084fc]">function</span> <span className="text-[#fbbf24]">registerChannel</span>(</div>
                            <div>{'  '}<span className="text-[#c084fc]">string</span> name,</div>
                            <div>{'  '}<span className="text-[#c084fc]">uint256</span> deadline</div>
                            <div>) <span className="text-[#c084fc]">external returns</span> (<span className="text-[#c084fc]">bool</span>);</div>
                            <br />
                            <div className="text-fg-muted">// Earn a fixed 5% on every sale</div>
                            <div><span className="text-[#c084fc]">event</span> <span className="text-[#fbbf24]">SalesChannelCredited</span>(</div>
                            <div>{'  '}<span className="text-[#c084fc]">uint256 indexed</span> chnId,</div>
                            <div>{'  '}<span className="text-[#c084fc]">uint256</span> amount</div>
                            <div>);</div>
                        </div>
                    </div>
                </section>

                {/* ===== LIVE STATS ===== */}
                <section id="stats" className="py-12 md:py-20">
                    <div className={eyebrowCls}>{t('stats.eyebrow')}</div>
                    <h2 className={sectionTitleCls}>{t('stats.title')}</h2>
                    <p className={sectionLeadCls}>{t('stats.lead')}</p>
                    <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-px bg-border-subtle border border-border-subtle rounded-lg overflow-hidden">
                        <BigStat value={usdSmall(3180000)} label={t('stats.lotteryPrizes')} />
                        <BigStat value={usdSmall(1020000)} label={t('stats.scratchPrizes')} />
                    </div>
                </section>

                {/* ===== CTA ===== */}
                <section className="py-12 md:py-20">
                    <div
                        className="relative overflow-hidden rounded-xl border border-border-subtle p-10 md:p-14 text-center"
                        style={{
                            backgroundImage:
                                'radial-gradient(ellipse 80% 80% at 50% 50%, rgba(0,229,255,0.08), transparent 70%), linear-gradient(180deg, rgba(255,255,255,0.03), rgba(255,255,255,0.01))',
                        }}
                    >
                        <div
                            aria-hidden
                            className="absolute inset-0 pointer-events-none"
                            style={{
                                backgroundImage:
                                    'linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)',
                                backgroundSize: '32px 32px',
                                maskImage: 'radial-gradient(ellipse at center, black, transparent 70%)',
                                WebkitMaskImage: 'radial-gradient(ellipse at center, black, transparent 70%)',
                            }}
                        />
                        <div className="relative">
                            <h2 className="text-3xl md:text-5xl font-bold tracking-tight">{t('footerCta.title')}</h2>
                            <p className="mt-3 text-fg-secondary">
                                {t('footerCta.subtitle')}
                            </p>
                            <div className="mt-7 flex flex-col items-center gap-3">
                                <div className="flex items-center justify-center gap-3 flex-wrap">
                                    <Link href="/launch/lottery/buy-ticket">
                                        <Button variant="primary" size="lg">
                                            <Ticket size={16} />
                                            {t('footerCta.lottery')}
                                        </Button>
                                    </Link>
                                    <Link href="/launch/scratchcard/buy-card">
                                        <Button variant="primary" size="lg">
                                            <Sparkles size={16} />
                                            {t('footerCta.scratch')}
                                        </Button>
                                    </Link>
                                </div>
                                <div className="flex items-center justify-center gap-3 flex-wrap">
                                    <Link href="/docs">
                                        <Button variant="ghost" size="lg">
                                            {t('nav.docs')}
                                            <ArrowRight size={14} />
                                        </Button>
                                    </Link>
                                    <Link href="/docs/whitepaper">
                                        <Button variant="ghost" size="lg">
                                            {t('footerCta.whitepaper')}
                                            <ArrowRight size={14} />
                                        </Button>
                                    </Link>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

            </main>

            <Footer />
        </>
    );
}
