'use client';

import Link from 'next/link'
import { ArrowRight, Zap, Lock, FileCode2, ExternalLink, Megaphone } from 'lucide-react'

import Header from './components/header'
import Footer from './launch/components/footer'
import { Button } from './components/ui/button'
import { cn } from './lib/cn'

const NAV = [
    { title: 'How it works', name: 'how',         href: '#how' },
    { title: 'Tokenomics',   name: 'tokenomics',  href: '#tokenomics' },
    { title: 'Channels',     name: 'channels',    href: '#channels' },
    { title: 'Stats',        name: 'stats',       href: '#stats' },
];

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

function FlowStep({ index, title, desc, isLast }) {
    return (
        <div className="relative rounded-lg border border-border-subtle bg-gradient-to-b from-white/[0.03] to-white/[0.01] p-5">
            <div className="font-mono text-[0.7rem] uppercase tracking-[0.16em] text-accent-cyan mb-2">
                STEP 0{index}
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

function TokenCard({ symbol, title, desc, meta, accent = 'cyan' }) {
    const tone = {
        cyan:   { text: 'text-accent-cyan',   glow: 'rgba(0,229,255,0.3)' },
        violet: { text: 'text-accent-violet', glow: 'rgba(168,85,247,0.3)' },
        pink:   { text: 'text-accent-pink',   glow: 'rgba(244,114,182,0.3)' },
    }[accent] || { text: 'text-accent-cyan', glow: 'rgba(0,229,255,0.3)' };

    return (
        <div
            className="relative overflow-hidden rounded-lg border border-border-subtle bg-gradient-to-b from-white/[0.03] to-white/[0.01] p-6"
            style={{
                backgroundImage: `radial-gradient(circle at 110% -10%, ${tone.glow}, transparent 60%)`,
            }}
        >
            <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-bg-overlay border border-border-subtle font-mono text-xs mb-3', tone.text)}>
                {symbol}
            </span>
            <h3 className="text-xl font-bold mb-2">{title}</h3>
            <p className="text-fg-secondary text-sm leading-relaxed mb-5">{desc}</p>
            <div className="grid grid-cols-2 gap-3 pt-4 border-t border-white/[0.04]">
                {meta.map((m, i) => (
                    <div key={i}>
                        <div className="text-[0.65rem] uppercase tracking-[0.16em] text-fg-muted">{m.label}</div>
                        <div className="font-mono text-sm font-semibold mt-0.5">{m.value}</div>
                    </div>
                ))}
            </div>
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
    return (
        <>
            <Header navList={NAV}>
                <Link href="/launch/lottery/issue">
                    <Button variant="primary" size="sm">
                        Launch App
                        <ArrowRight size={14} />
                    </Button>
                </Link>
            </Header>

            <main className="mx-auto max-w-7xl px-4 md:px-8">

                {/* ===== HERO ===== */}
                <section className="py-12 md:py-24 text-center">
                    <div className={heroBadgeCls}>
                        <span className="h-1.5 w-1.5 rounded-full bg-accent-cyan shadow-[0_0_8px_var(--accent-cyan)]" />
                        ISSUE #2058 · LIVE NOW
                    </div>
                    <h1 className="mt-6 text-5xl md:text-7xl font-extrabold leading-[1.05] tracking-tight">
                        <span className="bg-gradient-to-b from-white to-fg-muted bg-clip-text text-transparent">Pick 5+2.</span>
                        <br />
                        <span className="bg-gradient-to-br from-accent-cyan to-accent-violet bg-clip-text text-transparent drop-shadow-[0_0_48px_rgba(0,229,255,0.4)]">
                            Win on-chain.
                        </span>
                    </h1>
                    <p className="mt-5 mx-auto max-w-xl text-base md:text-lg text-fg-secondary leading-relaxed">
                        Every draw is verifiable. Every prize auto-settles. Every block matters.
                        No house, no custodian — just code, math, and Ethereum.
                    </p>

                    <div className="mt-8 flex items-center justify-center gap-3 flex-wrap">
                        <Link href="/launch/lottery/issue">
                            <Button variant="primary" size="lg">
                                Launch App
                                <ArrowRight size={16} />
                            </Button>
                        </Link>
                        <Button variant="secondary" size="lg">Read Docs</Button>
                    </div>

                    <div className="mt-12 grid grid-cols-2 md:grid-cols-4 gap-3 max-w-2xl mx-auto">
                        <HeroStat value="$128,540" label="Live Pool" />
                        <HeroStat value="2,058"     label="Issues Drawn" />
                        <HeroStat value="12,847"    label="Tickets Sold" />
                        <HeroStat value="3,412"     label="Investors" />
                    </div>

                    <div className="mt-10 flex items-center justify-center gap-3 flex-wrap text-fg-muted text-xs">
                        <span>Deployed on</span>
                        <ChainPill label="Ethereum" dot="bg-accent-cyan" />
                        <ChainPill label="Sepolia"  dot="bg-accent-violet" />
                        <ChainPill label="Holesky"  dot="bg-accent-pink" />
                    </div>
                </section>

                {/* ===== WHY ON-CHAIN ===== */}
                <section className="py-12 md:py-20">
                    <div className={eyebrowCls}>Why on-chain</div>
                    <h2 className={sectionTitleCls}>Trustless by design, not by promise</h2>
                    <p className={sectionLeadCls}>
                        Every part of the protocol — randomness, prize pool, payout — runs on Ethereum smart contracts.
                        Anyone can verify. No one can tamper.
                    </p>
                    <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-4">
                        <FeatureCard Icon={Zap} title="Verifiable Randomness" link="View commit logic">
                            Draws are seeded by future block hashes — committed in advance, revealed by the chain itself.
                            No oracle, no operator.
                        </FeatureCard>
                        <FeatureCard Icon={Lock} title="Non-custodial Pools" link="View PrizePool">
                            Ticket revenue goes straight into <code className="font-mono text-xs">PrizePool</code> and{' '}
                            <code className="font-mono text-xs">GuaranteePool</code> contracts. Funds are released only by code — never held by us.
                        </FeatureCard>
                        <FeatureCard Icon={FileCode2} title="Open Contracts" link="Read contracts">
                            Source verified on Etherscan. Audited. Forkable. The protocol belongs to the people who hold and play it.
                        </FeatureCard>
                    </div>
                </section>

                {/* ===== HOW IT WORKS ===== */}
                <section id="how" className="py-12 md:py-20">
                    <div className={eyebrowCls}>How it works</div>
                    <h2 className={sectionTitleCls}>From a tap to a payout — entirely on-chain</h2>
                    <p className={sectionLeadCls}>
                        The block clock is the draw clock. Every issue lives, draws and settles purely from chain state.
                    </p>
                    <div className="mt-10 grid grid-cols-1 md:grid-cols-4 gap-4">
                        <FlowStep index={1} title="Pick numbers" desc="Choose 5 reds (1–35) and 2 blues (1–12). Or quick-pick using your wallet entropy." />
                        <FlowStep index={2} title="On-chain commit" desc="One transaction with USDT, USDC, DAI, WETH or GLC. EIP-2612 permit when supported — no double approval." />
                        <FlowStep index={3} title="Block-driven draw" desc="Every N blocks, the contract reads a future blockhash as the seed. The draw is deterministic and public." />
                        <FlowStep index={4} title="Auto settle" desc="Winners claim with one click. Investment & DAO holders auto-share a slice. Channels earn referral fees." isLast />
                    </div>
                </section>

                {/* ===== TOKENOMICS ===== */}
                <section id="tokenomics" className="py-12 md:py-20">
                    <div className={eyebrowCls}>Tokenomics</div>
                    <h2 className={sectionTitleCls}>Three tokens, one economy</h2>
                    <p className={sectionLeadCls}>
                        Players, investors and governors each get a token aligned to their role —
                        and each captures a different slice of the protocol.
                    </p>
                    <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-4">
                        <TokenCard
                            symbol="GLC · ERC-20"
                            title="Great Coin"
                            desc="Pay for tickets. Receive prizes. The native settlement token of the protocol, fully on-chain."
                            meta={[
                                { label: 'Supply',   value: '21,000,000' },
                                { label: 'Decimals', value: '18' },
                            ]}
                            accent="cyan"
                        />
                        <TokenCard
                            symbol="INV · ERC-20"
                            title="Investment Coin"
                            desc="Stake into the prize pool. Share unclaimed prizes & protocol yield. Fully composable with the wider DeFi stack."
                            meta={[
                                { label: 'Pool TVL', value: '$842K' },
                                { label: 'Holders',  value: '3,412' },
                            ]}
                            accent="violet"
                        />
                        <TokenCard
                            symbol="DAO · ERC-20"
                            title="DAO Coin"
                            desc="Govern protocol parameters. Earn benefit-pool dividends. One-token-one-vote, on-chain proposals, no off-chain trust."
                            meta={[
                                { label: 'Voters',    value: '1,284' },
                                { label: 'Proposals', value: '42' },
                            ]}
                            accent="pink"
                        />
                    </div>
                </section>

                {/* ===== SALES CHANNELS ===== */}
                <section id="channels" className="py-12 md:py-20">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-10 items-center">
                        <div>
                            <div className="font-mono text-[0.78rem] uppercase tracking-[0.18em] text-accent-cyan">Sales channels</div>
                            <h2 className="mt-3 text-3xl md:text-4xl font-bold tracking-tight">
                                Sell tickets, earn on-chain
                            </h2>
                            <p className="mt-4 text-fg-secondary leading-relaxed">
                                Anyone can become a channel — a community, a dApp, a Telegram bot —
                                and earn a fee on every ticket sold through them. No paperwork. One contract call.
                            </p>
                            <ul className="mt-5 space-y-2.5 text-sm text-fg-secondary">
                                {[
                                    <>Permissionless registration via <code className="font-mono text-xs">SalesChannel</code></>,
                                    'Configurable referral split, encoded in the channel ID',
                                    'Settled per ticket, withdrawable any time',
                                    'Fully traceable on Etherscan — no hidden flow',
                                ].map((line, i) => (
                                    <li key={i} className="flex gap-2">
                                        <span className="text-accent-cyan font-bold shrink-0">✓</span>
                                        <span>{line}</span>
                                    </li>
                                ))}
                            </ul>
                            <div className="mt-7">
                                <Link href="/launch/channel">
                                    <Button variant="secondary" size="md">
                                        <Megaphone size={14} />
                                        Become a channel
                                    </Button>
                                </Link>
                            </div>
                        </div>

                        <div className="rounded-lg bg-[#060912] border border-border-subtle p-5 font-mono text-xs leading-relaxed overflow-x-auto">
                            <div className="flex items-center gap-1.5 pb-3 mb-3 border-b border-border-subtle">
                                <span className="h-2.5 w-2.5 rounded-full bg-[#2a2f3d]" />
                                <span className="h-2.5 w-2.5 rounded-full bg-[#2a2f3d]" />
                                <span className="h-2.5 w-2.5 rounded-full bg-[#2a2f3d]" />
                                <span className="ml-2 text-fg-muted text-[0.7rem]">SalesChannel.sol · register</span>
                            </div>
                            <div className="text-fg-muted">// Become a channel in one tx</div>
                            <div><span className="text-[#c084fc]">function</span> <span className="text-[#fbbf24]">registerChannel</span>(</div>
                            <div>{'  '}<span className="text-[#c084fc]">address</span> beneficiary,</div>
                            <div>{'  '}<span className="text-[#c084fc]">uint16</span> shareBps {'  '}<span className="text-fg-muted">// e.g. 200 = 2%</span></div>
                            <div>) <span className="text-[#c084fc]">external returns</span> (<span className="text-[#c084fc]">bytes32</span> channelId);</div>
                            <br />
                            <div className="text-fg-muted">// Earn on every ticket</div>
                            <div><span className="text-[#c084fc]">event</span> <span className="text-[#fbbf24]">ChannelRevenue</span>(</div>
                            <div>{'  '}<span className="text-[#c084fc]">bytes32 indexed</span> channelId,</div>
                            <div>{'  '}<span className="text-[#c084fc]">uint256</span> amount</div>
                            <div>);</div>
                        </div>
                    </div>
                </section>

                {/* ===== LIVE STATS ===== */}
                <section id="stats" className="py-12 md:py-20">
                    <div className={eyebrowCls}>Live protocol stats</div>
                    <h2 className={sectionTitleCls}>Numbers, on-chain, right now</h2>
                    <p className={sectionLeadCls}>All values stream from the contract. No backend.</p>
                    <div className="mt-10 grid grid-cols-2 md:grid-cols-4 gap-px bg-border-subtle border border-border-subtle rounded-lg overflow-hidden">
                        <BigStat value="$4.2M" label="Total Distributed" />
                        <BigStat value="2,058" label="Issues Drawn" />
                        <BigStat value="8,914" label="Unique Winners" />
                        <BigStat value="3,412" label="Active Investors" />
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
                            <h2 className="text-3xl md:text-5xl font-bold tracking-tight">Ready to play on-chain?</h2>
                            <p className="mt-3 text-fg-secondary">
                                Connect a wallet. Pick your numbers. The chain handles the rest.
                            </p>
                            <div className="mt-7 flex items-center justify-center gap-3 flex-wrap">
                                <Link href="/launch/lottery/issue">
                                    <Button variant="primary" size="lg">
                                        Launch App
                                        <ArrowRight size={16} />
                                    </Button>
                                </Link>
                                <Button variant="ghost" size="lg">
                                    Whitepaper
                                    <ExternalLink size={14} />
                                </Button>
                            </div>
                        </div>
                    </div>
                </section>

            </main>

            <Footer />
        </>
    );
}
