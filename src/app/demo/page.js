'use client';

import './demo.css';

export default function DemoPage() {
    return (
        <div className="gl-demo">
            <div className="gl-shell">

                {/* Header */}
                <header className="gl-header">
                    <div className="gl-logo">
                        <span className="gl-logo-mark">G</span>
                        <span>Great Lotto</span>
                    </div>
                    <nav className="gl-nav-desktop">
                        <a className="gl-nav-link active">Issue</a>
                        <a className="gl-nav-link">Explore</a>
                        <a className="gl-nav-link">Mine</a>
                        <a className="gl-nav-link">Draw</a>
                        <a className="gl-nav-link">Investment</a>
                        <a className="gl-nav-link">DAO</a>
                    </nav>
                    <button className="gl-btn gl-btn-secondary gl-btn-sm">
                        <span>0xA1B2…3F4D</span>
                    </button>
                </header>

                {/* Hero — current issue */}
                <section className="gl-hero">
                    <div className="gl-card gl-card-glow">
                        <div className="gl-hero-meta">
                            <span className="gl-chip gl-chip-live">LIVE</span>
                            <span className="gl-chip">ISSUE #2058</span>
                            <span className="gl-chip">BLOCK 5,820,144</span>
                        </div>
                        <h1 className="gl-hero-title">Place your bet for the next draw</h1>
                        <p className="gl-hero-subtitle">
                            Pick 5 red balls (1–35) and 2 blue balls (1–12). Prize pool grows with every ticket.
                        </p>

                        <div className="gl-pool">
                            <span className="gl-pool-label">Prize Pool</span>
                            <span className="gl-pool-amount gl-mono">128,540.27</span>
                            <span className="gl-pool-unit">USDT</span>
                        </div>

                        <div className="gl-countdown">
                            <div className="gl-countdown-cell">
                                <div className="gl-countdown-value">02</div>
                                <div className="gl-countdown-label">Days</div>
                            </div>
                            <div className="gl-countdown-cell">
                                <div className="gl-countdown-value">14</div>
                                <div className="gl-countdown-label">Hours</div>
                            </div>
                            <div className="gl-countdown-cell">
                                <div className="gl-countdown-value">37</div>
                                <div className="gl-countdown-label">Min</div>
                            </div>
                            <div className="gl-countdown-cell">
                                <div className="gl-countdown-value">29</div>
                                <div className="gl-countdown-label">Sec</div>
                            </div>
                        </div>

                        <div className="gl-row">
                            <button className="gl-btn gl-btn-primary">Buy ticket</button>
                            <button className="gl-btn gl-btn-secondary">Quick pick</button>
                            <button className="gl-btn gl-btn-ghost">View odds</button>
                        </div>
                    </div>
                </section>

                {/* Last winning numbers */}
                <section className="gl-section">
                    <h2 className="gl-section-title">Last winning numbers · Issue #2057</h2>
                    <div className="gl-card">
                        <div className="gl-balls">
                            <span className="gl-ball gl-ball-red gl-ball-pulse">07</span>
                            <span className="gl-ball gl-ball-red gl-ball-pulse">14</span>
                            <span className="gl-ball gl-ball-red gl-ball-pulse">22</span>
                            <span className="gl-ball gl-ball-red gl-ball-pulse">28</span>
                            <span className="gl-ball gl-ball-red gl-ball-pulse">31</span>
                            <span className="gl-ball-divider"></span>
                            <span className="gl-ball gl-ball-blue gl-ball-pulse">03</span>
                            <span className="gl-ball gl-ball-blue gl-ball-pulse">09</span>
                        </div>
                        <div className="gl-row gl-mt-16">
                            <span className="gl-chip">DRAWN AT BLOCK 5,818,920</span>
                            <span className="gl-chip">SEED 0x9f…2e</span>
                            <span className="gl-spacer" />
                            <button className="gl-btn gl-btn-ghost gl-btn-sm">Verify on-chain</button>
                        </div>
                    </div>
                </section>

                {/* Stats grid */}
                <section className="gl-section">
                    <h2 className="gl-section-title">Protocol stats</h2>
                    <div className="gl-grid gl-grid-3">
                        <div className="gl-card">
                            <div className="gl-stat-label">GLC Price</div>
                            <div className="gl-stat-value gl-mono">$1.082</div>
                            <div className="gl-stat-delta gl-stat-delta-up">↑ 2.34% · 24h</div>
                        </div>
                        <div className="gl-card">
                            <div className="gl-stat-label">Tickets sold</div>
                            <div className="gl-stat-value gl-mono">12,847</div>
                            <div className="gl-stat-delta gl-muted">this issue</div>
                        </div>
                        <div className="gl-card">
                            <div className="gl-stat-label">Total Investors</div>
                            <div className="gl-stat-value gl-mono">3,412</div>
                            <div className="gl-stat-delta gl-stat-delta-up">↑ 18 today</div>
                        </div>
                    </div>
                </section>

                {/* Transactions */}
                <section className="gl-section">
                    <h2 className="gl-section-title">Recent transactions</h2>
                    <div className="gl-card" style={{ padding: 12 }}>
                        <div className="gl-tx-row">
                            <div className="gl-tx-icon gl-tx-icon-pending">⏳</div>
                            <div className="gl-tx-main">
                                <div className="gl-tx-title">Buy 1 ticket</div>
                                <div className="gl-tx-meta">0x3a8c…91fb · pending confirmation</div>
                            </div>
                            <div className="gl-tx-amount">−6.00 USDT</div>
                        </div>
                        <div className="gl-tx-row">
                            <div className="gl-tx-icon gl-tx-icon-success">✓</div>
                            <div className="gl-tx-main">
                                <div className="gl-tx-title">Approve USDT</div>
                                <div className="gl-tx-meta">0x9c12…ee04 · 2 min ago</div>
                            </div>
                            <div className="gl-tx-amount gl-muted">—</div>
                        </div>
                        <div className="gl-tx-row">
                            <div className="gl-tx-icon gl-tx-icon-success">✓</div>
                            <div className="gl-tx-main">
                                <div className="gl-tx-title">Claim prize · Issue #2056</div>
                                <div className="gl-tx-meta">0x441e…a230 · 1 hour ago</div>
                            </div>
                            <div className="gl-tx-amount" style={{ color: 'var(--success)' }}>+428.50 USDT</div>
                        </div>
                        <div className="gl-tx-row">
                            <div className="gl-tx-icon gl-tx-icon-failed">✕</div>
                            <div className="gl-tx-main">
                                <div className="gl-tx-title">Stake GLC</div>
                                <div className="gl-tx-meta">0x771a…0e8d · reverted</div>
                            </div>
                            <div className="gl-tx-amount gl-muted">—</div>
                        </div>
                    </div>
                </section>

                {/* Color palette */}
                <section className="gl-section">
                    <h2 className="gl-section-title">Design tokens · Color</h2>
                    <div className="gl-swatches">
                        <div className="gl-swatch" style={{ background: '#0A0E1A' }}>
                            <div className="gl-swatch-name">bg / base</div>
                            <div className="gl-swatch-hex">#0A0E1A</div>
                        </div>
                        <div className="gl-swatch" style={{ background: '#101529' }}>
                            <div className="gl-swatch-name">bg / elevated</div>
                            <div className="gl-swatch-hex">#101529</div>
                        </div>
                        <div className="gl-swatch" style={{ background: '#00E5FF', color: '#0A0E1A' }}>
                            <div className="gl-swatch-name">accent / cyan</div>
                            <div className="gl-swatch-hex">#00E5FF</div>
                        </div>
                        <div className="gl-swatch" style={{ background: '#A855F7', color: '#fff' }}>
                            <div className="gl-swatch-name">accent / violet</div>
                            <div className="gl-swatch-hex">#A855F7</div>
                        </div>
                        <div className="gl-swatch" style={{ background: '#F472B6', color: '#0A0E1A' }}>
                            <div className="gl-swatch-name">accent / pink</div>
                            <div className="gl-swatch-hex">#F472B6</div>
                        </div>
                        <div className="gl-swatch" style={{ background: '#34D399', color: '#0A0E1A' }}>
                            <div className="gl-swatch-name">success</div>
                            <div className="gl-swatch-hex">#34D399</div>
                        </div>
                        <div className="gl-swatch" style={{ background: '#FBBF24', color: '#0A0E1A' }}>
                            <div className="gl-swatch-name">warning</div>
                            <div className="gl-swatch-hex">#FBBF24</div>
                        </div>
                        <div className="gl-swatch" style={{ background: '#F87171', color: '#0A0E1A' }}>
                            <div className="gl-swatch-name">danger</div>
                            <div className="gl-swatch-hex">#F87171</div>
                        </div>
                    </div>
                </section>

                {/* Typography sample */}
                <section className="gl-section">
                    <h2 className="gl-section-title">Typography</h2>
                    <div className="gl-card gl-stack">
                        <div>
                            <div className="gl-stat-label">Display · Inter 700</div>
                            <div style={{ fontSize: '2.4rem', fontWeight: 700, letterSpacing: '-0.02em' }}>
                                Win big, on-chain.
                            </div>
                        </div>
                        <div>
                            <div className="gl-stat-label">Body · Inter 400</div>
                            <div style={{ color: 'var(--text-secondary)' }}>
                                Every draw is verifiable on-chain. No house, no custodian, just code.
                            </div>
                        </div>
                        <div>
                            <div className="gl-stat-label">Numeric · JetBrains Mono</div>
                            <div className="gl-mono" style={{ fontSize: '1.2rem' }}>
                                0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb1 · 128,540.27 USDT · ↑ 2.34%
                            </div>
                        </div>
                    </div>
                </section>

            </div>

            {/* Bottom nav (mobile only) */}
            <nav className="gl-bottomnav">
                <div className="gl-bottomnav-item active">
                    <span className="gl-bottomnav-icon">🎟</span>
                    <span>Issue</span>
                </div>
                <div className="gl-bottomnav-item">
                    <span className="gl-bottomnav-icon">🔭</span>
                    <span>Explore</span>
                </div>
                <div className="gl-bottomnav-item">
                    <span className="gl-bottomnav-icon">⛏</span>
                    <span>Mine</span>
                </div>
                <div className="gl-bottomnav-item">
                    <span className="gl-bottomnav-icon">📊</span>
                    <span>Invest</span>
                </div>
                <div className="gl-bottomnav-item">
                    <span className="gl-bottomnav-icon">🏛</span>
                    <span>DAO</span>
                </div>
            </nav>
        </div>
    );
}
